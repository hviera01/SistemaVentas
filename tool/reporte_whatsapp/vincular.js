const fs = require('fs');
const path = require('path');
const pino = require('pino');
const { default: makeWASocket, fetchLatestWaWebVersion, useMultiFileAuthState, Browsers, DisconnectReason } = require('@whiskeysockets/baileys');

const AUTH_DIR = path.join(__dirname, 'auth_info');
const NUMERO = '50432566571';

if (fs.existsSync(AUTH_DIR)) {
  const respaldo = path.join(__dirname, `auth_info_vieja_${Date.now()}`);
  fs.renameSync(AUTH_DIR, respaldo);
}

let codigoPedido = false;

async function conectar() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestWaWebVersion({}).catch(() => ({ version: undefined }));
  const sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }), browser: Browsers.windows('Chrome') });
  sock.ev.on('creds.update', saveCreds);

  if (!state.creds.registered && !codigoPedido) {
    codigoPedido = true;
    setTimeout(async () => {
      const codigo = await sock.requestPairingCode(NUMERO);
      console.log('\n==============================');
      console.log(`  CÓDIGO:  ${codigo.slice(0, 4)}-${codigo.slice(4)}`);
      console.log('==============================');
      console.log('WhatsApp > Dispositivos vinculados > Vincular un dispositivo >');
      console.log('"Vincular con el número de teléfono" y escribí el código.\n');
    }, 3000);
  }

  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'open') {
      console.log('VINCULADO_OK. Ya podés cerrar esta ventana.');
      setTimeout(() => process.exit(0), 3000);
    }
    if (connection === 'close') {
      const motivo = lastDisconnect?.error?.output?.statusCode;
      if (motivo === DisconnectReason.loggedOut) {
        console.log('El código venció o fue rechazado. Volvé a correr "npm run vincular".');
        process.exit(1);
      }
      if (motivo === DisconnectReason.restartRequired || state.creds.registered) {
        conectar();
      } else {
        console.log(`Conexión cerrada (${motivo}). Volvé a correr "npm run vincular".`);
        process.exit(1);
      }
    }
  });
}

conectar();
