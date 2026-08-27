import {createClient} from "@supabase/supabase-js"

const supabaseUrl = "https://fepbalafueksaplytxrm.supabase.co"
const supabaseAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZlcGJhbGFmdWVrc2FwbHl0eHJtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc3ODQxMTQsImV4cCI6MjEwMzM2MDExNH0.yYo_Jp3bibL6VD6rTUgZfk-7sVlZW1GY1RqT1_JytyE"

export const supabase = createClient(supabaseUrl, supabaseAnonKey);