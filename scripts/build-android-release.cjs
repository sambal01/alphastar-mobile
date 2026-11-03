'use strict';
// Local APK packaging only. This does not deploy a backend, install an app,
// change signing keys, or publish the APK. Existing named APKs are preserved.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { spawnSync, execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), native = path.join(root, 'android');
const config = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const version = config.version, build = config.android.versionCode;
if (!/^\d+\.\d+\.\d+$/.test(version) || !Number.isSafeInteger(build) || build < 1) throw Error('Invalid release version');
const gradle = fs.readFileSync(path.join(native, 'app/build.gradle'), 'utf8');
if (!gradle.includes('versionCode ' + build) || !gradle.includes('versionName "' + version + '"')) throw Error('Expo and native versions disagree');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const files = execFileSync('rg', ['--files', 'src', 'assets', 'schemas', 'plugins', 'modules', '-g', '!**/build/**', '-g', '!**/.gradle/**', '-g', '!**/node_modules/**'], { cwd: root, encoding: 'utf8', windowsHide: true }).trim().split(/\r?\n/);
for (const name of ['app.json', 'index.ts', 'package.json', 'package-lock.json', 'babel.config.js', 'metro.config.js', 'tsconfig.json', 'android/app/build.gradle']) if (fs.existsSync(path.join(root, name))) files.push(name);
const manifest = Object.fromEntries([...new Set(files)].sort().map(name => [name.replace(/\\/g, '/'), hash(fs.readFileSync(path.join(root, name)))]));
const folder = path.join(native, 'app/build/outputs/apk/release'), evidence = path.join(root, '.expo');
const backups = path.join(evidence, 'apk-backups');
fs.mkdirSync(backups, { recursive: true });
const previous = {};
for (const name of fs.existsSync(folder) ? fs.readdirSync(folder).filter(name => /^Alphastar-[\d.]+-build\d+(?:-test)?\.apk(?:\.sha256)?$/.test(name)) : []) {
  const original = path.join(folder, name), backup = path.join(backups, name), digest = hash(fs.readFileSync(original));
  if (fs.existsSync(backup)) { if (hash(fs.readFileSync(backup)) !== digest) throw Error('Conflicting APK backup: ' + name); }
  else fs.copyFileSync(original, backup, fs.constants.COPYFILE_EXCL);
  previous[name] = digest;
}
fs.writeFileSync(path.join(evidence, `apk${build}-source-manifest.json`), JSON.stringify({ version, build, files: manifest, previous }, null, 2));
const env = { ...process.env };
const allow = new Set(['EXPO_PUBLIC_FIREBASE_API_KEY', 'EXPO_PUBLIC_FIREBASE_APP_ID', 'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
  'EXPO_PUBLIC_FIREBASE_DATABASE_URL', 'EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', 'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
  'EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET', 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID', 'EXPO_PUBLIC_GOOGLE_CLIENT_ID',
  'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID', 'EXPO_PUBLIC_TAWK_DIRECT_CHAT_LINK', 'EXPO_PUBLIC_TAWK_PROPERTY_ID', 'EXPO_PUBLIC_TAWK_WIDGET_ID']);
if (fs.existsSync(path.join(root, '.env'))) {
  const parsed = require(path.join(root, 'backend/node_modules/dotenv')).parse(fs.readFileSync(path.join(root, '.env')));
  for (const name of allow) if (parsed[name] !== undefined && env[name] === undefined) env[name] = parsed[name];
}
if (env.EXPO_PUBLIC_FIREBASE_PROJECT_ID && env.EXPO_PUBLIC_FIREBASE_PROJECT_ID !== 'alpha-star-clinic-mobile') throw Error('Unexpected Firebase project');
Object.assign(env, { EXPO_PUBLIC_ALPHASTAR_API_BASE_URL: 'https://alphastar-mobile.onrender.com/api', EXPO_PUBLIC_ALPHASTAR_API_HOST: '',
  EXPO_PUBLIC_DEBUG_CACHE: 'false', EXPO_NO_DOTENV: '1', NODE_ENV: 'production', CI: '1', DEBUG: '',
  JAVA_HOME: process.env.ALPHASTAR_BUILD_JAVA_HOME || 'C:/Program Files/Android/Android Studio/jbr' });
env.PATH = path.dirname(process.execPath) + ';' + path.join(env.JAVA_HOME, 'bin') + ';' + (env.PATH || '');
console.log(`Building APK ${version}/build ${build} from current source using the existing signing configuration.`);
console.log('No server, Firebase, account or patient-data deployment is performed.');
const result = spawnSync(path.join(env.JAVA_HOME, 'bin/java.exe'), ['-Xmx64m', '-Xms64m', '-Dorg.gradle.appname=gradlew', '-jar',
  path.join(native, 'gradle/wrapper/gradle-wrapper.jar'), '--no-daemon', '--console=plain', '--max-workers=2', 'assembleRelease', '-PalphastarReleaseProjectRoot=' + root],
  { cwd: native, env, stdio: 'inherit', windowsHide: true });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
