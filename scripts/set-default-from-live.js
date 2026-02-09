#!/usr/bin/env node
// =============================================================================
// VARSAYILANI CANLIDAKİ KONUMLARA GÖRE AYARLA
// =============================================================================
// Yöntem A - Dosyadan (Firebase izin hatası olursa):
//   1. Canlıda düzenle, Kaydet. Sol menüden "Varsayılanı indir" tıkla.
//   2. İndirilen default-layout.json dosyasını FLOW/data/ içine koy.
//   3. node scripts/set-default-from-live.js data/default-layout.json
// Yöntem B - Firebase'den (veritabanı okumaya izin varsa):
//   node scripts/set-default-from-live.js
// Sonra: git add data/org.json && git commit -m "..." && git push
// =============================================================================

const fs = require('fs');
const path = require('path');

const orgJsonPath = path.join(__dirname, '..', 'data', 'org.json');
const layoutFile = process.argv[2];

function normalize(data) {
  if (!data) return data;
  let d = { ...data };
  if (d.coordinators && !Array.isArray(d.coordinators) && typeof d.coordinators === 'object')
    d.coordinators = Object.values(d.coordinators);
  if (d.executives && !Array.isArray(d.executives) && typeof d.executives === 'object')
    d.executives = Object.values(d.executives);
  if (!d.coordinators) d.coordinators = [];
  if (!d.management) d.management = [];
  if (!d.executives) d.executives = [];
  if (!d.mainCoordinators) d.mainCoordinators = [];
  if (!d.cityPersonnel) d.cityPersonnel = [];
  return d;
}

function applyPositions(orgData, positions) {
  if (!positions || typeof positions !== 'object') return orgData;
  const data = JSON.parse(JSON.stringify(orgData));

  ['management', 'executives', 'mainCoordinators'].forEach(key => {
    if (Array.isArray(data[key])) {
      data[key].forEach(item => {
        if (item.id && positions[item.id]) item.position = { ...positions[item.id] };
      });
    }
  });
  if (Array.isArray(data.coordinators)) {
    data.coordinators.forEach(coord => {
      if (coord.id && positions[coord.id]) coord.position = { ...positions[coord.id] };
    });
  }
  return data;
}

function main() {
  try {
    console.log('');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  VARSAYILAN = CANLIDAKİ KONUMLAR → org.json');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

    let orgData;
    let positions = {};

    const tryPath1 = layoutFile && path.resolve(process.cwd(), layoutFile);
    const tryPath2 = layoutFile && path.join(__dirname, '..', layoutFile);
    const fullPath = (tryPath1 && fs.existsSync(tryPath1)) ? tryPath1 : (tryPath2 && fs.existsSync(tryPath2)) ? tryPath2 : null;
    if (fullPath) {
      console.log('  📂 Dosyadan okunuyor:', fullPath);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const payload = JSON.parse(raw);
      orgData = normalize(payload.orgData || payload);
      positions = payload.positions || {};
      console.log('  📦 orgData:', orgData.coordinators?.length || 0, 'koordinatör');
      console.log('  📍 positions:', Object.keys(positions).length, 'node');
    } else {
      console.error('❌ Dosya verilmedi veya bulunamadı.');
      console.error('   Canlıda "Varsayılanı indir" tıkla, indirilen default-layout.json dosyasını FLOW/data/ içine koy.');
      console.error('   Sonra: node scripts/set-default-from-live.js data/default-layout.json');
      process.exit(1);
    }

    orgData = applyPositions(orgData, positions);

    const backupPath = path.join(__dirname, '..', 'data', `org.json.backup.${Date.now()}`);
    if (fs.existsSync(orgJsonPath)) {
      fs.copyFileSync(orgJsonPath, backupPath);
      console.log('  💾 Yedek:', path.basename(backupPath));
    }

    // Ana node + tüm alt birim (detail-*) pozisyonları org.json içinde; başka PC'de aynı düzen gelsin
    const output = { orgData, positions };
    fs.writeFileSync(orgJsonPath, JSON.stringify(output, null, 2), 'utf8');
    console.log('');
    console.log('✅ org.json güncellendi (veri + tüm pozisyonlar, alt birimler dahil).');
    console.log('');
    console.log('Sonraki adım: git add data/org.json && git commit -m "Default layout canlidaki konumlar" && git push');
    console.log('');
    process.exit(0);
  } catch (err) {
    console.error('❌ Hata:', err.message);
    process.exit(1);
  }
}

// Dosya verildiyse dosyadan oku (Firebase izin hatası olmaz)
const resolvedPath = layoutFile ? path.resolve(process.cwd(), layoutFile) : null;
if (resolvedPath && fs.existsSync(resolvedPath)) {
  main();
} else {
  (async () => {
    try {
      const { initializeApp } = require('firebase/app');
      const { getDatabase, ref, get } = require('firebase/database');
      const firebaseConfig = {
        apiKey: "AIzaSyCrSbdQZSFd8VYWW8a-h2ToNs6FJSHZdXc",
        authDomain: "t3-vakfi-org.firebaseapp.com",
        databaseURL: "https://t3-vakfi-org-default-rtdb.firebaseio.com",
        projectId: "t3-vakfi-org",
        storageBucket: "t3-vakfi-org.firebasestorage.app",
        messagingSenderId: "218972745568",
        appId: "1:218972745568:web:4626c4ff1e03e9da323805",
        measurementId: "G-X2TN72QCF1"
      };
      const app = initializeApp(firebaseConfig);
      const database = getDatabase(app);
      const projectId = 'main';
      const [dataSnap, posSnap] = await Promise.all([
        get(ref(database, `orgData/${projectId}`)),
        get(ref(database, `positions/${projectId}`))
      ]);
      if (!dataSnap.exists()) {
        console.error('❌ Firebase\'de orgData/main yok. Önce canlıda Kaydet\'e bas.');
        console.error('   Veya canlıda "Varsayılanı indir" tıkla, dosyayı data/ içine koy, sonra:');
        console.error('   node scripts/set-default-from-live.js data/default-layout.json');
        process.exit(1);
      }
      let orgData = normalize(dataSnap.val());
      const positions = posSnap.exists() ? posSnap.val() : {};
      console.log('  📦 orgData:', orgData.coordinators?.length || 0, 'koordinatör');
      console.log('  📍 positions:', Object.keys(positions).length, 'node');
      orgData = applyPositions(orgData, positions);
      const backupPath = path.join(__dirname, '..', 'data', `org.json.backup.${Date.now()}`);
      if (fs.existsSync(orgJsonPath)) {
        fs.copyFileSync(orgJsonPath, backupPath);
        console.log('  💾 Yedek:', path.basename(backupPath));
      }
      const output = { orgData, positions };
      fs.writeFileSync(orgJsonPath, JSON.stringify(output, null, 2), 'utf8');
      console.log('');
      console.log('✅ org.json güncellendi (veri + tüm pozisyonlar).');
      console.log('   Sonraki: git add data/org.json && git commit -m "Default layout canlidaki konumlar" && git push');
      console.log('');
      process.exit(0);
    } catch (err) {
      console.error('❌ Hata:', err.message);
      console.error('   Firebase izin hatası olabilir. Canlıda "Varsayılanı indir" tıkla, indirilen dosyayı FLOW/data/ içine koy, sonra:');
      console.error('   node scripts/set-default-from-live.js data/default-layout.json');
      process.exit(1);
    }
  })();
}
