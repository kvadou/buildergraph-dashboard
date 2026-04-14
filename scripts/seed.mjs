import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

const BUILDERGRAPH_DIR = resolve(__dirname, '..', '..', 'buildergraph');
const profile = JSON.parse(readFileSync(resolve(BUILDERGRAPH_DIR, 'data', 'kvadou-profile.json'), 'utf-8'));

const availability = {
  status: 'open',
  hoursPerWeek: 40,
  engagementTypes: ['full-time', 'contract', 'project-based'],
  salaryRange: { min: 150000, max: 200000, currency: 'USD' },
  startDate: 'immediately',
  location: 'Minneapolis, MN',
  remote: true,
};

const contact = {
  github: 'https://github.com/kvadou',
  linkedin: 'https://linkedin.com/in/dougkvamme',
  portfolio: 'https://portfolio-two-lovat-3v55fpj4k5.vercel.app',
};

const { data, error } = await supabase
  .from('profiles')
  .upsert({
    username: 'kvadou',
    github_id: '15655389',
    profile_data: profile,
    availability,
    contact,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'username' })
  .select()
  .single();

if (error) {
  console.error('Seed failed:', error);
  process.exit(1);
}

console.log('Profile seeded:', data.id);
