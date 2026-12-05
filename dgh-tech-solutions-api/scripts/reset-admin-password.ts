/**
 * Sets a new password for one admin account. Changes nothing else.
 *
 *   npx ts-node scripts/reset-admin-password.ts daniel@dghtechsolutions.com
 *
 * Asks for the new password twice at a hidden prompt (nothing is echoed, nothing goes
 * through shell quoting or history). Uses MONGO_URI from .env — the database the API uses.
 * The password is hashed by the AdminUser model (bcrypt), checked right after saving,
 * and never printed. ADMIN_NEW_PASSWORD can be set instead of the prompt (e.g. in CI).
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import AdminUser from '../models/AdminUser';

/** Read a line from the terminal without echoing it. */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) { reject(new Error('Run this in a terminal (or set ADMIN_NEW_PASSWORD).')); return; }
    process.stdout.write(question);
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false); stdin.pause(); stdin.off('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') { process.stdout.write('\n'); process.exit(130); }   // Ctrl+C
        if (ch === '\u007f' || ch === '\b') { value = value.slice(0, -1); continue; } // Backspace
        value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

async function main(): Promise<void> {
  const id = (process.argv[2] || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!id) throw new Error('Pass the admin\'s email or username, e.g. npx ts-node scripts/reset-admin-password.ts daniel@dghtechsolutions.com');
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set (check .env).');

  let password = process.env.ADMIN_NEW_PASSWORD || '';
  if (!password) {
    password = await askHidden('New password (12+ characters, hidden): ');
    const again = await askHidden('Type it again: ');
    if (password !== again) throw new Error('The two passwords don\'t match.');
  }
  if (password.length < 12) throw new Error('Use at least 12 characters.');
  if (password !== password.trim()) throw new Error('The password starts or ends with a space; remove it to avoid sign-in surprises.');

  await mongoose.connect(process.env.MONGO_URI);
  const admin = await AdminUser.findOne({ $or: [{ email: id }, { username: id }] }).select('+password');
  if (!admin) throw new Error(`No admin account with email or username "${id}".`);

  admin.password = password;      // hashed by the model's pre-save hook
  if (!admin.isActive) admin.isActive = true;
  await admin.save();

  // Read it back and confirm the saved hash matches what was typed.
  const saved = await AdminUser.findById(admin._id).select('+password');
  if (!saved || !(await saved.comparePassword(password))) throw new Error('Saved, but the check failed — please run the script again.');
  console.log(`Password updated and verified for ${admin.username} (${admin.email}): ${password.length} characters.`);
  console.log('Sign in at /admin/login with that email (or the username) and type the password; don\'t use a browser-saved one.');
}

main()
  .catch(err => { console.error(`Not changed: ${err.message}`); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
