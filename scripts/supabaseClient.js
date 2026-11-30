/**
 * ECOSTUDY SUPABASE CLIENT MODULE
 * Connects EcoStudy web application with Supabase Cloud backend.
 */

let createClient = null;
let supabaseInstance = null;

// Tải thư viện Supabase trong nền (non-blocking) để không làm treo trang nếu mất mạng hoặc CDN không phản hồi
import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')
  .then(mod => {
    createClient = mod.createClient;
    console.log("🌱 Supabase Cloud Client loaded successfully.");
  })
  .catch(err => {
    console.warn("Supabase CDN không thể tải (hoạt động offline/local):", err);
  });

export const SUPABASE_URL = "https://qhcerdjvqiowohsdjmeo.supabase.co";
export const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_vUdehpLusqBN4mpiH-02lQ_nnMGn0ZA";

// Retrieve saved anon key from LocalStorage or use preconfigured default
export const getSupabaseAnonKey = () => {
  return localStorage.getItem('ECOSTUDY_SUPABASE_ANON_KEY') || DEFAULT_SUPABASE_ANON_KEY;
};

export const setSupabaseAnonKey = (key) => {
  if (key) {
    localStorage.setItem('ECOSTUDY_SUPABASE_ANON_KEY', key.trim());
  } else {
    localStorage.removeItem('ECOSTUDY_SUPABASE_ANON_KEY');
  }
};

let supabaseInstance = null;

export const getSupabase = () => {
  const anonKey = getSupabaseAnonKey();
  if (!anonKey || typeof createClient !== 'function') {
    return null;
  }
  if (!supabaseInstance) {
    try {
      supabaseInstance = createClient(SUPABASE_URL, anonKey);
    } catch (err) {
      console.warn("Failed to initialize Supabase client:", err);
      return null;
    }
  }
  return supabaseInstance;
};
