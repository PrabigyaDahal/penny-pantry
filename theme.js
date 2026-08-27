export const colors = {
  primary: '#0A0A0A',
  primaryText: '#FFFFFF',
  background: '#FFFFFF',
  surface: '#F7F7F5',
  border: '#ECECE9',
  text: '#141414',
  textMuted: '#8A8A8A',
  warningBg: '#FCEFC7',
  warningText: '#8A6D1D',
  // Cycled through for avatar circles so each person gets a distinct color
  avatarPalette: ['#F4A261', '#8ECAE6', '#F6BFD8', '#B7E4C7', '#CDB4DB'],
};

export const radius = { sm: 8, md: 14, pill: 999 };
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };

// Deterministic color per user, based on their id — so the same person
// always gets the same avatar color across screens/sessions.
export function colorForId(id) {
  const sum = id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return colors.avatarPalette[sum % colors.avatarPalette.length];
}