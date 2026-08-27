import { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { Image, Alert } from "react-native"; // add Image and Alert to your existing react-native import
import * as ImagePicker from "expo-image-picker";
import DragList from "react-native-draglist";
import { supabase } from "../supabaseClient";
import Button from "../components/Button";

export default function ListDetailScreen({ list, session, onBack }) {
  const [items, setItems] = useState([]);
  const [newItemName, setNewItemName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteMessage, setInviteMessage] = useState("");
  const [pendingImageUri, setPendingImageUri] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [checkoutMode, setCheckoutMode] = useState(false);
  const [priceDrafts, setPriceDrafts] = useState({}); // { itemId: '3.50' } — local text while typing
  const isOwner = session.user.id === list.owner_id;

  useEffect(() => {
    fetchItems();

    // Subscribe to live changes on this list's items. Whenever any row in
    // list_items changes (insert/update/delete) AND it belongs to this
    // list, Postgres pushes the change to us instantly — this is what
    // makes a roommate's added item appear on your screen without refreshing.
    const channel = supabase
      .channel(`items-${list.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "list_items",
          filter: `list_id=eq.${list.id}`,
        },
        () => fetchItems(),
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, [list.id]);
  useEffect(() => {
    setPriceDrafts((prev) => {
      const next = { ...prev };
      items.forEach((item) => {
        if (next[item.id] === undefined) {
          next[item.id] = item.price != null ? String(item.price) : "";
        }
      });
      return next;
    });
  }, [items]);

  async function fetchItems() {
    const { data, error } = await supabase
      .from("list_items")
      .select("*")
      .eq("list_id", list.id)
      .order("sort_order");

    if (error) console.log("Error fetching items:", error.message);
    else setItems(data);
  }

  async function addItem() {
    if (!newItemName.trim()) return;
    setUploading(true);

    let imageUrl = null;
    try {
      if (pendingImageUri) {
        imageUrl = await uploadImage(pendingImageUri);
      }
    } catch (e) {
      console.log("Image upload failed:", e.message);
      Alert.alert("Photo upload failed", "Adding the item without a photo.");
    }

    const { error } = await supabase.from("list_items").insert({
      list_id: list.id,
      name: newItemName.trim(),
      added_by: session.user.id,
      image_url: imageUrl,
    });

    if (error) console.log("Error adding item:", error.message);
    setNewItemName("");
    setPendingImageUri(null);
    setUploading(false);
  }

  async function pickImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Permission needed",
        "We need access to your photos to attach one.",
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.6, // compress a bit — keeps uploads fast and storage cheap
    });
    if (!result.canceled) {
      setPendingImageUri(result.assets[0].uri);
    }
  }

  // Converts the local file URI into raw bytes Supabase Storage can accept,
  // uploads it, and returns a public URL to save on the item row.
  async function uploadImage(uri) {
    const response = await fetch(uri);
    const blob = await response.blob();
    const arrayBuffer = await new Response(blob).arrayBuffer();

    const fileName = `${list.id}/${Date.now()}.jpg`;
    const { error } = await supabase.storage
      .from("item-photos")
      .upload(fileName, arrayBuffer, { contentType: "image/jpeg" });

    if (error) throw error;

    const { data } = supabase.storage
      .from("item-photos")
      .getPublicUrl(fileName);
    return data.publicUrl;
  }

  async function inviteMember() {
    setInviteMessage("");
    const email = inviteEmail.trim();
    if (!email) return;

    // Step 1: find the invitee's profile row by email
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id")
      .eq("email", email)
      .single();

    if (profileError || !profile) {
      setInviteMessage(
        "No account found for that email — ask them to sign up first.",
      );
      return;
    }

    // Step 2: add them to list_members
    const { error: memberError } = await supabase
      .from("list_members")
      .insert({ list_id: list.id, user_id: profile.id, role: "member" });

    if (memberError) {
      // Postgres error code 23505 = unique constraint violation —
      // in our case, that means they're already a member.
      if (memberError.code === "23505")
        setInviteMessage("That person is already on this list.");
      else setInviteMessage(memberError.message);
      return;
    }

    // Step 3: mark the list as shared (only matters if it was still 'personal')
    await supabase.from("lists").update({ type: "shared" }).eq("id", list.id);

    setInviteMessage(`Invited ${email}!`);
    setInviteEmail("");
  }

  async function toggleChecked(item) {
    const { error } = await supabase
      .from("list_items")
      .update({ is_checked: !item.is_checked })
      .eq("id", item.id);

    if (error) console.log("Error updating item:", error.message);
  }
  async function savePrice(itemId, value) {
    const parsed = parseFloat(value);
    const { error } = await supabase
      .from("list_items")
      .update({ price: isNaN(parsed) ? null : parsed })
      .eq("id", itemId);
    if (error) console.log("Error saving price:", error.message);
  }

  async function persistOrder(newItems) {
    // Optimistically update local state immediately so the drag feels instant...
    setItems(newItems);
    // ...then save everyone's new position in the background.
    const updates = newItems.map((item, index) =>
      supabase
        .from("list_items")
        .update({ sort_order: index })
        .eq("id", item.id),
    );
    await Promise.all(updates);
  }

  async function moveItem(index, direction) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const a = items[index];
    const b = items[targetIndex];

    // Swap positions optimistically so the UI feels instant...
    const reordered = [...items];
    [reordered[index], reordered[targetIndex]] = [
      reordered[targetIndex],
      reordered[index],
    ];
    setItems(reordered);

    // ...then persist both swapped rows.
    await Promise.all([
      supabase
        .from("list_items")
        .update({ sort_order: b.sort_order })
        .eq("id", a.id),
      supabase
        .from("list_items")
        .update({ sort_order: a.sort_order })
        .eq("id", b.id),
    ]);
  }

  async function onReordered(fromIndex, toIndex) {
    const reordered = [...items];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    // Update local state instantly so the drag feels responsive...
    setItems(reordered);

    // ...then persist every row's new position in the background.
    const updates = reordered.map((item, index) =>
      supabase
        .from("list_items")
        .update({ sort_order: index })
        .eq("id", item.id),
    );
    await Promise.all(updates);
  }

  const checkoutTotal = items
    .filter((item) => item.is_checked)
    .reduce((sum, item) => sum + (Number(item.price) || 0), 0);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.back}>‹ Back</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.title}>{list.name}</Text>
      {isOwner && (
        <View style={styles.inviteBox}>
          <View style={styles.row}>
            <TextInput
              style={styles.input}
              placeholder="Invite by email"
              autoCapitalize="none"
              keyboardType="email-address"
              value={inviteEmail}
              onChangeText={setInviteEmail}
            />
            <Button title="Invite" onPress={inviteMember} />
          </View>
          {inviteMessage ? (
            <Text style={styles.inviteMessage}>{inviteMessage}</Text>
          ) : null}
        </View>
      )}

      {pendingImageUri && (
        <View style={styles.previewRow}>
          <Image
            source={{ uri: pendingImageUri }}
            style={styles.previewImage}
          />
          <TouchableOpacity onPress={() => setPendingImageUri(null)}>
            <Text style={styles.removePreview}>Remove</Text>
          </TouchableOpacity>
        </View>
      )}
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          placeholder="Add an item..."
          value={newItemName}
          onChangeText={setNewItemName}
        />
        <TouchableOpacity onPress={pickImage} style={styles.photoButton}>
          <Text>📷</Text>
        </TouchableOpacity>
        <Button
          title={uploading ? "..." : "Add"}
          onPress={addItem}
          disabled={uploading}
        />
      </View>

      <DragList
        data={items}
        keyExtractor={(item) => String(item.id)}
        onReordered={onReordered}
        renderItem={({ item, index, onDragStart, onDragEnd, isActive }) => (
          <View style={[styles.itemRow, isActive && styles.itemRowActive]}>
            <TouchableOpacity
              onPress={() => toggleChecked(item)}
              style={styles.checkbox}
            >
              <Text style={styles.checkboxText}>
                {item.is_checked ? "☑" : "☐"}
              </Text>
            </TouchableOpacity>

            {item.image_url ? (
              <Image
                source={{ uri: item.image_url }}
                style={styles.itemThumb}
              />
            ) : (
              <View style={styles.itemThumbPlaceholder} />
            )}

            <Text
              style={[styles.itemText, item.is_checked && styles.itemChecked]}
              numberOfLines={1}
            >
              {item.name}
            </Text>

            {checkoutMode && (
              <TextInput
                style={styles.priceInput}
                placeholder="$0.00"
                keyboardType="decimal-pad"
                value={priceDrafts[item.id] ?? ""}
                onChangeText={(v) =>
                  setPriceDrafts((prev) => ({ ...prev, [item.id]: v }))
                }
                onEndEditing={() => savePrice(item.id, priceDrafts[item.id])}
              />
            )}

            <TouchableOpacity
              onPressIn={onDragStart}
              onPressOut={onDragEnd}
              style={styles.dragHandle}
            >
              <Text style={styles.dragHandleText}>⋮⋮</Text>
            </TouchableOpacity>
          </View>
        )}
      />
      <TouchableOpacity
        onPress={() => setCheckoutMode((v) => !v)}
        style={styles.checkoutToggle}
      >
        <Button
          style={styles.checkoutToggleText}
          title={checkoutMode ? "Done" : "🛒 Checkout  "}
          onPress={() => setCheckoutMode((v) => !v)}
        />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 60, paddingHorizontal: 20 },
  back: { color: "#2E7D32", fontSize: 16, marginBottom: 8 },
  title: { fontSize: 24, fontWeight: "bold", marginBottom: 16 },
  row: { flexDirection: "row", gap: 8, marginBottom: 16, alignItems: "center" },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    padding: 10,
  },
  itemRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  itemText: { fontSize: 16 },
  itemChecked: { color: "#aaa", textDecorationLine: "line-through" },
  inviteBox: { marginBottom: 8 },
  inviteMessage: { fontSize: 12, color: "#666", marginBottom: 8 },
  previewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },
  previewImage: { width: 48, height: 48, borderRadius: 8 },
  removePreview: { color: "#c0392b", fontSize: 13 },
  photoButton: { padding: 10 },
  itemRow: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  itemThumb: { width: 40, height: 40, borderRadius: 8 },
  itemThumbPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: "#f0f0f0",
  },
  checkoutToggle: {
    margin: "auto",
  },
  checkoutToggleText: {
    marginLeft: "auto",
    fontSize: 20,
  },
  itemRowActive: { backgroundColor: "#f5f5f5" },
  dragHandle: { paddingLeft: 8, marginLeft: "auto" },
  dragHandleText: { fontSize: 18, color: "#bbb" },
});
