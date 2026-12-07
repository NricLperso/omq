import { createClient } from '@supabase/supabase-js'
const URL = 'https://oeydqgaslbfweppwifwm.supabase.co'
const KEY = 'sb_publishable_M1hhyclMuCYtcFrqqRxkdw_XqZWTIWB'
export const sb = createClient(URL, KEY, { auth: { persistSession: false } })
export async function rpc(fn, args) {
  const { data, error } = await sb.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data
}
