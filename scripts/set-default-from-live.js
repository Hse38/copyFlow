#!/usr/bin/env node
// =============================================================================
// VARSAYILANI CANLIDAKİ KONUMLARA GÖRE AYARLA
// =============================================================================
// 1. Canlıda (ekincilabs.xyz) şemayı istediğin gibi düzenle, "Kaydet"e bas.
// 2. Bu scripti çalıştır: node scripts/set-default-from-live.js
// 3. org.json güncellenir (veri + pozisyonlar Firebase'deki gibi olur).
// 4. git add data/org.json && git commit -m "..." && git push
// Böylece varsayılan hep bu konumlarda kalır; her PC aynı düzeni görür.
// =============================================================================

const { initializeApp } = require('firebase/app');
const { getDatabase, ref, get } = require('firebase/database');
const fs = require('fs');
const path = require('path');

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
const orgJsonPath = path.join(__dirname, '..', 'data', 'org.json');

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

async function main() {
  try {
    console.log('');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  VARSAYILAN = CANLIDAKİ KONUMLAR (Firebase → org.json)');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

    const [dataSnap, posSnap] = await Promise.all([
      get(ref(database, `orgData/${projectId}`)),
      get(ref(database, `positions/${projectId}`))
    ]);

    if (!dataSnap.exists()) {
      console.error('❌ Firebase\'de orgData/main yok. Önce canlıda Kaydet\'e bas.');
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

    fs.writeFileSync(orgJsonPath, JSON.stringify(orgData, null, 2), 'utf8');
    console.log('');
    console.log('✅ org.json güncellendi (veri + pozisyonlar = canlıdaki gibi).');
    console.log('');
    console.log('Sonraki adım: git add data/org.json && git commit -m "Default layout canlidaki konumlar" && git push');
    console.log('');
    process.exit(0);
  } catch (err) {
    console.error('❌ Hata:', err.message);
    process.exit(1);
  }
}

main();
