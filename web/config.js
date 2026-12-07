// ============================================================
//  TETAPAN: tampal URL Web App Google Apps Script anda (lihat PANDUAN.md)
//  PIN admin TIDAK disimpan di sini; ia dalam Script properties (ADMIN_PIN).
// ============================================================
window.SHEETS_URL = 'https://script.google.com/macros/s/AKfycbzdtTiOeADLeHCz1wzbdSHXdzPdsksAuOJgK5mSrXd0psLeqWEEp1gde7nIAEbpCalW/exec';
window.EVENT_CFG = {
  tarikhAcara: '2026-12-07T19:30:00+08:00',
  bilanganHadiah: 30,
  // Anugerah Terpaling: id mesti sama dengan TERPALING dalam apps-script/Code.gs
  terpaling: [
    { id: 'tegas', nama: 'Terpaling Tegas' },
    { id: 'sporting', nama: 'Terpaling Sporting' },
    { id: 'happy', nama: 'Terpaling Happy-Go-Lucky' },
    { id: 'multitasking', nama: 'Terpaling Multitasking' },
    { id: 'mendonia', nama: 'Terpaling Mendonia' },
  ],
  // Best Dress King & Queen: id mesti sama dengan BESTDRESS dalam apps-script/Code.gs
  bestdress: [
    { id: 'bdking', nama: 'King', calon: [
      { id: 'k1', nama: 'Hafiz Yusoff', unit: 'Unit Tanah' },
      { id: 'k2', nama: 'Nor Sharul', unit: 'Teknikal' },
      { id: 'k3', nama: 'Rizal Ahmad', unit: 'TSUB' },
    ] },
    { id: 'bdqueen', nama: 'Queen', calon: [
      { id: 'q1', nama: 'Normiza', unit: 'Admin' },
      { id: 'q2', nama: 'Hairul Ameelda', unit: '' },
      { id: 'q3', nama: 'Tuan Farhana', unit: '' },
    ] },
  ],
  kategori: [
    { id: 'menyerlah', nama: 'Anugerah Checkers Paling Menyerlah', jantina: '' },
    { id: 'king', nama: 'Best Dress - King', jantina: 'L' },
    { id: 'queen', nama: 'Best Dress - Queen', jantina: 'P' },
  ],
};
