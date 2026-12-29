/**
 * Meneruskan google.script.run di index.html ke doPost di Kode.gs,
 * sehingga index.html yang sama jalan di Apps Script maupun di GitHub Pages.
 */
(function () {
  'use strict';

  // GitHub Pages tidak bisa mengirim header anti-bingkai, jadi halaman menolak tampil di dalam situs lain
  if (window.top !== window.self) {
    document.documentElement.style.display = 'none';
    throw new Error('Portal tidak boleh ditampilkan di dalam situs lain.');
  }

  const config = window.KONTRAK_GITHUB || {};
  const API_PATTERN = /^https:\/\/script\.google\.com\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/;
  const LOCAL_PATTERN = /^http:\/\/(localhost|127\.0\.0\.1):\d+\/exec$/;
  const isLocalPage = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const isConfigured = API_PATTERN.test(config.api) || (isLocalPage && LOCAL_PATTERN.test(config.api));
  if (!/\.apps\.googleusercontent\.com$/.test(config.clientId || '')) config.clientId = '';
  window.KONTRAK_GITHUB = config;

  // Setelah permintaan terkirim, hasilnya bisa sudah tersimpan walau jawabannya tidak sampai
  const UNCERTAIN = ' Muat ulang data dulu untuk memastikan perubahan sudah tersimpan atau belum.';
  const READ_ONLY = /^(get|refresh|check|verify|masuk|keluar|perpanjang)/;

  async function call(name, args) {
    if (!isConfigured) throw new Error('Alamat backend belum diisi. Tempel URL Web App yang berakhiran /exec di config.js.');
    const hint = READ_ONLY.test(name) ? ' Coba lagi sebentar.' : UNCERTAIN;
    let response;
    try {
      // Badan berupa string dikirim sebagai text/plain, jadi browser tidak meminta preflight yang tidak bisa dijawab Apps Script
      response = await fetch(config.api, {
        method: 'POST',
        body: JSON.stringify({ fn: name, args: args }),
        credentials: 'omit',
        referrerPolicy: 'no-referrer'
      });
    } catch (error) {
      throw new Error('Tidak bisa menghubungi server. Periksa koneksi internet.' + hint);
    }
    const answer = await response.json().catch(function () { return null; });
    if (!answer || typeof answer.ok !== 'boolean') {
      throw new Error('Server tidak menjawab dengan benar (kode ' + response.status + ').' + hint);
    }
    if (!answer.ok) throw new Error(answer.pesan);
    return answer.data === undefined ? null : answer.data;
  }

  function runner(onSuccess, onFailure) {
    return new Proxy({}, {
      get: function (_, name) {
        if (name === 'withSuccessHandler') return function (fn) { return runner(fn, onFailure); };
        if (name === 'withFailureHandler') return function (fn) { return runner(onSuccess, fn); };
        return function () {
          call(String(name), Array.prototype.slice.call(arguments)).then(
            function (data) { if (onSuccess) onSuccess(data); },
            function (error) {
              if (onFailure) onFailure(error);
              else console.error('Panggilan ' + String(name) + ' gagal:', error);
            }
          );
        };
      }
    });
  }

  window.google = window.google || {};
  window.google.script = { run: runner(null, null) };
})();
