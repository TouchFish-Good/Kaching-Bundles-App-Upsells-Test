import type { AdminLocale } from './admin-locale';

const choices: Record<AdminLocale, [string, string, string]> = {
  'zh-Hans': ['活动已被更新。请选择要继续编辑的版本，保存本地版本会覆盖最新设置。', '使用最新版本', '恢复本地修改'],
  'zh-Hant': ['活動已更新。請選擇要繼續編輯的版本，儲存本機版本將覆蓋最新設定。', '使用最新版本', '還原本機修改'],
  en: ['This campaign changed. Saving your local copy will overwrite the latest settings.', 'Use latest version', 'Restore local edits'],
  fr: ['La campagne a changé. Enregistrer votre copie locale remplacera les derniers réglages.', 'Utiliser la dernière version', 'Restaurer les modifications locales'],
  de: ['Die Aktion wurde geändert. Das Speichern der lokalen Kopie überschreibt die neuesten Einstellungen.', 'Neueste Version nutzen', 'Lokale Änderungen wiederherstellen'],
  es: ['La campaña cambió. Guardar tu copia local sobrescribirá los ajustes recientes.', 'Usar la última versión', 'Restaurar cambios locales'],
  it: ['La campagna è cambiata. Salvare la copia locale sovrascriverà le ultime impostazioni.', 'Usa ultima versione', 'Ripristina modifiche locali'],
  nl: ['De campagne is gewijzigd. De lokale kopie opslaan overschrijft de nieuwste instellingen.', 'Nieuwste versie gebruiken', 'Lokale wijzigingen herstellen'],
  sv: ['Kampanjen har ändrats. Om du sparar din lokala kopia skrivs de senaste inställningarna över.', 'Använd senaste versionen', 'Återställ lokala ändringar'],
  tr: ['Kampanya değişti. Yerel kopyayı kaydetmek en son ayarların üzerine yazar.', 'Son sürümü kullan', 'Yerel değişiklikleri geri yükle'],
  'pt-BR': ['A campanha mudou. Salvar a cópia local substituirá as configurações mais recentes.', 'Usar versão mais recente', 'Restaurar alterações locais'],
  ms: ['Kempen berubah. Menyimpan salinan tempatan akan menulis ganti tetapan terkini.', 'Guna versi terkini', 'Pulihkan perubahan tempatan'],
  th: ['แคมเปญมีการเปลี่ยนแปลง การบันทึกสำเนาในเครื่องจะเขียนทับการตั้งค่าล่าสุด', 'ใช้เวอร์ชันล่าสุด', 'กู้คืนการแก้ไขในเครื่อง'],
  id: ['Kampanye berubah. Menyimpan salinan lokal akan menimpa pengaturan terbaru.', 'Gunakan versi terbaru', 'Pulihkan perubahan lokal'],
  vi: ['Chiến dịch đã thay đổi. Lưu bản cục bộ sẽ ghi đè cài đặt mới nhất.', 'Dùng bản mới nhất', 'Khôi phục chỉnh sửa cục bộ'],
  ja: ['キャンペーンが更新されました。ローカルの変更を保存すると最新の設定が上書きされます。', '最新版を使用', 'ローカルの変更を復元'],
};

export function recoveryCopy(language: string) {
  return choices[language as AdminLocale] ?? choices.en;
}

const buttons: Record<AdminLocale, [string, string]> = {
  'zh-Hans': ['重新发布', '查看详情'],
  'zh-Hant': ['重新發布', '查看詳情'],
  en: ['Republish', 'View details'],
  fr: ['Republier', 'Voir les détails'],
  de: ['Erneut veröffentlichen', 'Details anzeigen'],
  es: ['Volver a publicar', 'Ver detalles'],
  it: ['Ripubblica', 'Vedi dettagli'],
  nl: ['Opnieuw publiceren', 'Details bekijken'],
  sv: ['Publicera igen', 'Visa detaljer'],
  tr: ['Yeniden yayınla', 'Ayrıntıları görüntüle'],
  'pt-BR': ['Publicar novamente', 'Ver detalhes'],
  ms: ['Terbitkan semula', 'Lihat butiran'],
  th: ['เผยแพร่อีกครั้ง', 'ดูรายละเอียด'],
  id: ['Terbitkan ulang', 'Lihat detail'],
  vi: ['Đăng lại', 'Xem chi tiết'],
  ja: ['再公開', '詳細を見る'],
};

export function editorButtons(language: string) {
  const [republish, details] = buttons[language as AdminLocale] ?? buttons.en;
  return { republish, coverageDetailsButton: (count: number) =>
    /^(zh|ja)/.test(language) ? `${details}（${count}）` : `${details} (${count})` };
}
