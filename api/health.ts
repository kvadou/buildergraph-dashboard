export default function handler(req: any, res: any) {
  res.status(200).json({ status: 'ok', env: !!process.env.SUPABASE_URL });
}
