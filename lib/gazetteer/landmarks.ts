/**
 * The 20 fixed `last_seen_location` landmarks that appear in the missing-persons
 * dataset, hand-geocoded from Nashik–Trimbakeshwar geography research and tagged
 * with a crowd "cluster":
 *   - NASHIK  : Ramkund / Panchavati / Godavari ghats (Vaishnava bathing)
 *   - TRIMBAK : Kushavarta Kund / Trimbakeshwar (Shaiva bathing, ~28 km west)
 *   - OUTER   : peripheral parking / transit nodes
 *
 * The 28 km gap between the two bathing centers is the key geographic fact: a
 * broadcast for a Ramkund case must NOT spam Trimbakeshwar, and two reports in
 * different clusters are weak location matches. coords are approximate (±).
 */

export interface Landmark {
  name: string;
  aliases?: string[];
  lon: number;
  lat: number;
  cluster: 'NASHIK' | 'TRIMBAK' | 'OUTER';
}

export const LANDMARKS: Landmark[] = [
  { name: 'Ramkund Ghat', aliases: ['ramkund', 'ram kund'], lon: 73.7906, lat: 20.0067, cluster: 'NASHIK' },
  { name: 'Panchavati Circle', aliases: ['panchavati', 'panchvati'], lon: 73.7920, lat: 20.0090, cluster: 'NASHIK' },
  { name: 'Gauri Patangan', aliases: ['gauri'], lon: 73.7918, lat: 20.0082, cluster: 'NASHIK' },
  { name: 'Laxmi Narayan Ghat', aliases: ['laxmi narayan', 'lakshmi narayan'], lon: 73.7930, lat: 20.0060, cluster: 'NASHIK' },
  { name: 'Dasak Ghat', aliases: ['dasak'], lon: 73.8400, lat: 19.9700, cluster: 'NASHIK' },
  { name: 'Nandur Ghat', aliases: ['nandur'], lon: 73.8000, lat: 20.0100, cluster: 'NASHIK' },
  { name: 'Takli Sangam', aliases: ['takli'], lon: 73.7800, lat: 19.9700, cluster: 'NASHIK' },
  { name: 'Kapila Sangam', aliases: ['kapila'], lon: 73.7400, lat: 20.0100, cluster: 'NASHIK' },
  { name: 'Sadhugram Gate 1', aliases: ['sadhugram gate 1', 'sadhugram 1', 'sadhugram'], lon: 73.8000, lat: 20.0150, cluster: 'NASHIK' },
  { name: 'Sadhugram Gate 2', aliases: ['sadhugram gate 2', 'sadhugram 2'], lon: 73.8050, lat: 20.0180, cluster: 'NASHIK' },
  { name: 'Main Police Chowki', aliases: ['police chowki', 'main chowki'], lon: 73.7967, lat: 20.0156, cluster: 'NASHIK' },
  { name: 'Nashik Road Station', aliases: ['nashik road', 'railway station', 'nashik road railway'], lon: 73.8406, lat: 19.9488, cluster: 'NASHIK' },
  { name: 'Bus Stand Nashik', aliases: ['bus stand', 'cbs', 'central bus stand'], lon: 73.7799, lat: 19.9972, cluster: 'NASHIK' },
  { name: 'Kushavart Kund', aliases: ['kushavart', 'kushavarta', 'kushavarta kund'], lon: 73.5300, lat: 19.9317, cluster: 'TRIMBAK' },
  { name: 'Trimbakeshwar Approach', aliases: ['trimbakeshwar', 'trimbak'], lon: 73.5500, lat: 19.9400, cluster: 'TRIMBAK' },
  { name: 'Trimbak Road', aliases: ['trimbak road'], lon: 73.7000, lat: 19.9700, cluster: 'TRIMBAK' },
  { name: 'Madsangvi Transit', aliases: ['madsangvi', 'madsangavi'], lon: 73.8300, lat: 20.0200, cluster: 'OUTER' },
  { name: 'Adgaon Parking', aliases: ['adgaon'], lon: 73.8269, lat: 20.0155, cluster: 'OUTER' },
  { name: 'Dindori Road Crossing', aliases: ['dindori', 'dindori road'], lon: 73.8030, lat: 20.0340, cluster: 'OUTER' },
  { name: 'Rajur Bahula', aliases: ['rajur', 'rajur bahula'], lon: 73.6730, lat: 19.9460, cluster: 'OUTER' },
];
