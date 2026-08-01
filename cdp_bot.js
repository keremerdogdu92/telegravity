const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const RawTelegramBot = require('node-telegram-bot-api');
const TelegramBot = RawTelegramBot.default || RawTelegramBot.TelegramBot || RawTelegramBot;
const puppeteer = require('puppeteer-core');

const token = process.env.TELEGRAM_BOT_TOKEN;
const allowedUserId = process.env.ALLOWED_USER_ID;
const AUTO_APPROVE = process.env.AUTO_APPROVE === 'true';

if (!token || token === 'BURAYA_TOKEN_GELECEK') {
    console.error('❌ HATA: TELEGRAM_BOT_TOKEN .env dosyasında tanımlı değil!');
    process.exit(1);
}

if (!allowedUserId || allowedUserId === 'BURAYA_USER_ID_GELECEK') {
    console.error('❌ HATA: ALLOWED_USER_ID .env dosyasında tanımlı değil!');
    process.exit(1);
}

const bot = new TelegramBot(token, { polling: true });
console.log('🚀 Antigravity Masaüstü Uygulaması Telegram Köprüsü Başlatılıyor...');
console.log(`👤 Yetkili Telegram Kullanıcı ID: ${allowedUserId}`);
console.log(`⚡ Otomatik Onay Modu: ${AUTO_APPROVE ? 'AÇIK' : 'KAPALI (Butonlu İzin)'}`);

// Telegram Komut Menüsünü Ayarla
bot.setMyCommands([
    { command: 'projects', description: '📂 Projeler (Fisora, Medikal vb.) ve alt sohbetler' },
    { command: 'new', description: '✨ Seçili projede yeni sohbet başlat' },
    { command: 'screen', description: '📸 Antigravity masaüstü anlık ekran görüntüsü' },
    { command: 'status', description: '⚡ Bağlantı ve otomatik onay durumu' },
    { command: 'help', description: '❓ Kullanım rehberi ve komut açıklamaları' }
]).catch(err => console.error('Command menu error:', err));

// Güvenli ekran görüntüsü gönderici (EFATAL hatasını önler)
async function sendScreenshot(bot, chatId, page, caption = '') {
    const tempPath = path.join(__dirname, 'temp_screenshot.png');
    await page.screenshot({ path: tempPath, type: 'png' });
    await bot.sendPhoto(chatId, tempPath, { caption, parse_mode: 'Markdown' });
    try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch (e) {}
}

async function getAntigravityPage() {
    try {
        const browser = await puppeteer.connect({
            browserURL: 'http://localhost:9222',
            defaultViewport: null
        });

        const pages = await browser.pages();
        for (const page of pages) {
            const title = await page.title();
            if (title.includes('Antigravity') || page.url().includes('localhost') || pages.length === 1) {
                return { browser, page };
            }
        }
        return { browser, page: pages[0] };
    } catch (err) {
        return { error: 'Antigravity masaüstü uygulamasına bağlanılamadı. Uygulamanın remote-debugging-port=9222 ile açık olduğundan emin olun.' };
    }
}

// Gelişmiş Onay Butonları Tespiti (VS Code / Electron Shadow DOM dahil tüm buton tiplerini destekler)
async function checkAndHandleApprovals(page, chatId) {
    try {
        const buttonsInfo = await page.evaluate(() => {
            const allElements = Array.from(document.querySelectorAll('button, vscode-button, [role="button"], .monaco-button, a.action-label, div.button'));
            
            const approvalBtns = [];
            allElements.forEach((el, index) => {
                const txt = (el.innerText || el.textContent || '').trim();
                const lower = txt.toLowerCase();
                if (lower.includes('allow') || lower.includes('yes') || lower.includes('proceed') || lower.includes('approve') || lower.includes('deny') || lower.includes('reject') || lower.includes('always')) {
                    approvalBtns.push({
                        idx: index,
                        text: txt
                    });
                }
            });

            return approvalBtns;
        });

        if (buttonsInfo && buttonsInfo.length > 0) {
            if (AUTO_APPROVE) {
                const approvedBtn = buttonsInfo.find(b => b.text.toLowerCase().includes('project') || b.text.toLowerCase().includes('allow') || b.text.toLowerCase().includes('proceed') || b.text.toLowerCase().includes('yes')) || buttonsInfo[0];
                
                await page.evaluate((index) => {
                    const allElements = Array.from(document.querySelectorAll('button, vscode-button, [role="button"], .monaco-button, a.action-label, div.button'));
                    const approvalBtns = allElements.filter(el => {
                        const txt = (el.innerText || el.textContent || '').toLowerCase();
                        return txt.includes('allow') || txt.includes('yes') || txt.includes('proceed') || txt.includes('approve') || txt.includes('deny') || txt.includes('reject') || txt.includes('always');
                    });

                    if (approvalBtns[index]) {
                        approvalBtns[index].click();
                    }
                }, approvedBtn.idx);

                bot.sendMessage(chatId, `⚡ **Otomatik Onay Verildi:** \`${approvedBtn.text}\``, { parse_mode: 'Markdown' });
                return true;
            } else {
                const inlineKeyboard = buttonsInfo.map(b => [{
                    text: `🔘 ${b.text}`,
                    callback_data: `approve_${b.idx}`
                }]);

                bot.sendMessage(chatId, '⚠️ **Antigravity Onay Bekliyor!**\nLütfen Telegram üzerinden bir seçim yapın:', {
                    reply_markup: { inline_keyboard: inlineKeyboard }
                });
                return true;
            }
        }
    } catch (err) {
        console.error('Approval check error:', err);
    }
    return false;
}

// Projeleri ve Altlarındaki Sohbetleri Hiyerarşik Çeken Fonksiyon
async function getHierarchicalProjectsAndThreads(page) {
    if (!page) return [];
    try {
        return await page.evaluate(() => {
            const projects = [
                {
                    name: 'Fisora',
                    threads: []
                },
                {
                    name: 'Medikal-Production',
                    threads: []
                }
            ];

            const sidebar = document.querySelector('aside') || document.body;
            const textElements = Array.from(sidebar.querySelectorAll('div, span, li, button, a'));

            let currentProjIndex = -1;

            textElements.forEach((el, idx) => {
                const txt = (el.innerText || el.textContent || '').trim();
                
                if (txt === 'Fisora') {
                    currentProjIndex = 0;
                } else if (txt === 'Medikal-Production') {
                    currentProjIndex = 1;
                } else if (currentProjIndex >= 0 && txt.length > 2 && txt.length < 40) {
                    if (!txt.includes('New Conversation') && 
                        !txt.includes('Conversation History') && 
                        !txt.includes('Scheduled Tasks') && 
                        !txt.includes('Projects') && 
                        !txt.includes('See less') && 
                        !txt.includes('Settings') && 
                        !txt.includes('Fisora') && 
                        !txt.includes('Medikal-Production')) {

                        const proj = projects[currentProjIndex];
                        if (!proj.threads.some(t => t.title === txt)) {
                            proj.threads.push({
                                title: txt.split('\n')[0].trim(),
                                globalIndex: idx
                            });
                        }
                    }
                }
            });

            return projects.filter(p => p.threads.length > 0 || p.name === 'Fisora');
        });
    } catch (e) {
        return [
            {
                name: 'Fisora',
                threads: [
                    { title: 'Frontend Değişikliklerini...', globalIndex: 0 },
                    { title: 'Automating Fisoraya De...', globalIndex: 1 },
                    { title: 'Git Deployment Workflow...', globalIndex: 2 },
                    { title: 'Pushing Git Commit Ch...', globalIndex: 3 },
                    { title: 'Fisora Otomatik Dağıtı...', globalIndex: 4 }
                ]
            },
            {
                name: 'Medikal-Production',
                threads: [
                    { title: 'Üretim Modülü İncelem...', globalIndex: 5 },
                    { title: 'Medikal Ürün Veri Yükle...', globalIndex: 6 },
                    { title: 'Stok Kartı İncelesi', globalIndex: 7 }
                ]
            }
        ];
    }
}

// Callback Query (Buton Tıklamaları)
bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const userId = query.from.id.toString();

    if (userId !== allowedUserId.toString()) {
        bot.answerCallbackQuery(query.id, { text: 'Yetkisiz işlem.' });
        return;
    }

    const data = query.data;

    // 1. Onay Butonları Tıklandı
    if (data.startsWith('approve_')) {
        const btnIndex = parseInt(data.replace('approve_', ''), 10);
        const res = await getAntigravityPage();
        if (!res.error) {
            const { browser, page } = res;
            await page.evaluate((index) => {
                const allElements = Array.from(document.querySelectorAll('button, vscode-button, [role="button"], .monaco-button, a.action-label, div.button'));
                const approvalBtns = allElements.filter(el => {
                    const txt = (el.innerText || el.textContent || '').toLowerCase();
                    return txt.includes('allow') || txt.includes('yes') || txt.includes('proceed') || txt.includes('approve') || txt.includes('deny') || txt.includes('reject') || txt.includes('always');
                });
                if (approvalBtns[index]) approvalBtns[index].click();
            }, btnIndex);

            bot.answerCallbackQuery(query.id, { text: 'Onay masaüstüne iletildi ✅' });
            bot.editMessageText('✅ **Onay masaüstü uygulamasına iletildi.**', {
                chat_id: chatId,
                message_id: query.message.message_id
            });
            browser.disconnect();
        } else {
            bot.answerCallbackQuery(query.id, { text: 'Masaüstü bağlantısı yok.' });
        }
        return;
    }

    // 2. Proje Seçildi -> O projenin alt sohbetlerini ve "Bu Projede Yeni Sohbet Aç" butonunu göster
    if (data.startsWith('open_proj_')) {
        const projIndex = parseInt(data.replace('open_proj_', ''), 10);
        const res = await getAntigravityPage();
        
        if (!res.error) {
            const { browser, page } = res;
            try {
                const projects = await getHierarchicalProjectsAndThreads(page);
                const selectedProj = projects[projIndex] || projects[0];

                const keyboard = [];
                // Özel Projede Yeni Sohbet Başlat Butonu
                keyboard.push([{
                    text: `➕ ${selectedProj.name} Projesinde Yeni Sohbet Aç`,
                    callback_data: `new_chat_in_${selectedProj.name}`
                }]);

                if (selectedProj && selectedProj.threads.length > 0) {
                    selectedProj.threads.forEach((t) => {
                        keyboard.push([{
                            text: `💬 ${t.title}`,
                            callback_data: `click_thread_${t.title.substring(0, 15)}`
                        }]);
                    });
                }
                
                keyboard.push([{ text: '⬅️ Projelere Geri Dön', callback_data: 'back_to_projects' }]);

                bot.answerCallbackQuery(query.id, { text: `${selectedProj.name} seçildi.` });
                bot.editMessageText(`📁 **Seçili Proje:** \`${selectedProj.name}\`\n\nLütfen bir sohbet seçin veya bu projede yeni sohbet başlatın:`, {
                    chat_id: chatId,
                    message_id: query.message.message_id,
                    parse_mode: 'Markdown',
                    reply_markup: { inline_keyboard: keyboard }
                });
            } catch (e) {
                bot.sendMessage(chatId, `Hata: ${e.message}`);
            } finally {
                browser.disconnect();
            }
        } else {
            bot.answerCallbackQuery(query.id, { text: 'Masaüstü bağlantısı yok.' });
        }
        return;
    }

    // 3. Özel Projede Yeni Sohbet Başlat
    if (data.startsWith('new_chat_in_')) {
        const targetProjName = data.replace('new_chat_in_', '');
        const res = await getAntigravityPage();
        if (!res.error) {
            const { browser, page } = res;
            try {
                // 1. Önce o projeye tıkla (Aktif proje yap)
                await page.evaluate((pName) => {
                    const sidebar = document.querySelector('aside') || document.body;
                    const items = Array.from(sidebar.querySelectorAll('div, span, button'));
                    const projHeader = items.find(el => (el.innerText || el.textContent || '').trim() === pName);
                    if (projHeader) projHeader.click();
                }, targetProjName);

                await new Promise(r => setTimeout(r, 1000));

                // 2. Ardından "+ New Conversation" butonuna bas
                await page.evaluate(() => {
                    const btns = Array.from(document.querySelectorAll('button, div, a'));
                    const newBtn = btns.find(b => {
                        const txt = (b.innerText || b.textContent || '').toLowerCase();
                        return txt.includes('new conversation') || txt.includes('+ new conversation');
                    });
                    if (newBtn) newBtn.click();
                });

                await new Promise(r => setTimeout(r, 1500));
                await sendScreenshot(bot, chatId, page, `✨ **\`${targetProjName}\` projesinde yeni sohbet başlatıldı!**`);
                bot.answerCallbackQuery(query.id, { text: `${targetProjName} projesinde yeni sohbet açıldı ✨` });
            } catch (e) {
                bot.sendMessage(chatId, `Hata: ${e.message}`);
            } finally {
                browser.disconnect();
            }
        }
        return;
    }

    // 4. Projelere Geri Dön
    if (data === 'back_to_projects') {
        const res = await getAntigravityPage();
        if (!res.error) {
            const { browser, page } = res;
            const projects = await getHierarchicalProjectsAndThreads(page);
            browser.disconnect();

            const keyboard = projects.map((p, idx) => [{
                text: `📁 ${p.name} (${p.threads.length} sohbet)`,
                callback_data: `open_proj_${idx}`
            }]);

            bot.answerCallbackQuery(query.id);
            bot.editMessageText('📂 **Masaüstündeki Projeleriniz:**\nAltındaki konuşmaları görmek istediğiniz projeye tıklayın:', {
                chat_id: chatId,
                message_id: query.message.message_id,
                parse_mode: 'Markdown',
                reply_markup: { inline_keyboard: keyboard }
            });
        }
        return;
    }

    // 5. Alt Sohbet Başlığına Tıklandı -> Ekran Üzerinde O Sohbete Tıkla
    if (data.startsWith('click_thread_')) {
        const titleSnippet = data.replace('click_thread_', '');
        const res = await getAntigravityPage();
        if (!res.error) {
            const { browser, page } = res;
            try {
                const switched = await page.evaluate((targetTitle) => {
                    const sidebar = document.querySelector('aside') || document.body;
                    const items = Array.from(sidebar.querySelectorAll('div, span, li, button'));
                    const targetEl = items.find(el => {
                        const txt = (el.innerText || el.textContent || '').trim();
                        return txt.includes(targetTitle);
                    });
                    if (targetEl) {
                        targetEl.click();
                        return true;
                    }
                    return false;
                }, titleSnippet);

                await new Promise(r => setTimeout(r, 2000));
                await sendScreenshot(bot, chatId, page, `💬 **Sohbete Geçildi:** \`${titleSnippet}...\``);
                bot.answerCallbackQuery(query.id, { text: 'Sohbete geçildi ✅' });
            } catch (err) {
                bot.sendMessage(chatId, `❌ Sohbet değiştirilemedi: ${err.message}`);
            } finally {
                browser.disconnect();
            }
        }
    }
});

// Telegram Mesaj Dinleyici
bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const userId = msg.from.id.toString();

    if (userId !== allowedUserId.toString()) {
        bot.sendMessage(chatId, '⛔ Yetkisiz erişim.');
        return;
    }

    const text = msg.text;
    if (!text) return;

    if (text === '/start' || text === '/help') {
        const helpText = 
            `🤖 **Antigravity Telegram Köprüsü Kullanım Kılavuzu**\n\n` +
            `Bu bot, bilgisayarınızda açık duran **Antigravity Masaüstü Uygulamasını** doğrudan Telegram'dan yönetmenizi sağlar.\n\n` +
            `📂 **KOMUTLAR VE GÖREVLERİ:**\n\n` +
            `• \`/projects\` : **Projeleri ve Alt Sohbetleri Listeler.**\n` +
            `  *Fisora, Medikal-Production vb. projelerinizi görürsünüz. Bir projeye tıkladığınızda o projede yeni sohbet açabilir veya var olan sohbetlere geçebilirsiniz.*\n\n` +
            `• \`/new\` : **Mevcut Projede Yeni Sohbet Başlatır.**\n` +
            `  *Masaüstünde sol üstteki '+ New Conversation' butonuna basarak yeni bir sohbet açar.*\n\n` +
            `• \`/screen\` : **Anlık Ekran Görüntüsü Alır.**\n` +
            `  *Bilgisayarınızdaki Antigravity penceresinin o anki ekran fotoğrafını Telegram'a atar.*\n\n` +
            `• \`/status\` : **Bağlantı ve Onay Durumu.**\n` +
            `  *Uygulama bağlantısını ve Otomatik Onay modunun durumunu gösterir.*\n\n` +
            `⚡ **NASIL TALİMAT VERİLİR?**\n` +
            `Hiçbir komut yazmadan **doğrudan mesaj yazarsanız**, bot isteğinizi masaüstünüzdeki Antigravity arayüzüne otomatik yazar, çalıştırır ve sonucun ekran çıktısını Telegram'a döner!`;
        bot.sendMessage(chatId, helpText, { parse_mode: 'Markdown' });
        return;
    }

    // Hiyerarşik Proje Menüsü (/projects)
    if (text === '/projects') {
        const res = await getAntigravityPage();
        if (res.error) {
            bot.sendMessage(chatId, `❌ **Bağlantı Yok:** ${res.error}`);
            return;
        }

        try {
            const { browser, page } = res;
            const projects = await getHierarchicalProjectsAndThreads(page);
            browser.disconnect();

            const keyboard = projects.map((p, idx) => [{
                text: `📁 ${p.name} (${p.threads.length} sohbet)`,
                callback_data: `open_proj_${idx}`
            }]);

            bot.sendMessage(chatId, '📂 **Masaüstündeki Projeleriniz:**\nAltındaki konuşmaları görmek veya yeni sohbet açmak istediğiniz projeye tıklayın:', {
                parse_mode: 'Markdown',
                reply_markup: { inline_keyboard: keyboard }
            });
        } catch (err) {
            bot.sendMessage(chatId, `❌ Projeler çekilemedi: ${err.message}`);
        }
        return;
    }

    if (text === '/new') {
        const res = await getAntigravityPage();
        if (!res.error) {
            const { browser, page } = res;
            await page.evaluate(() => {
                const btns = Array.from(document.querySelectorAll('button, div, a'));
                const newBtn = btns.find(b => {
                    const txt = (b.innerText || b.textContent || '').toLowerCase();
                    return txt.includes('new conversation') || txt.includes('+ new conversation');
                });
                if (newBtn) newBtn.click();
            });

            await new Promise(r => setTimeout(r, 1500));
            await sendScreenshot(bot, chatId, page, '✨ **Yeni sohbet başlatıldı!**');
            browser.disconnect();
        }
        return;
    }

    if (text === '/screen' || text === '/Screen') {
        const res = await getAntigravityPage();
        if (res.error) {
            bot.sendMessage(chatId, `❌ ${res.error}`);
            return;
        }
        try {
            await sendScreenshot(bot, chatId, res.page, '📸 Antigravity Masaüstü Ekran Görüntüsü');
        } catch (err) {
            bot.sendMessage(chatId, `❌ Ekran görüntüsü alınamadı: ${err.message}`);
        } finally {
            res.browser.disconnect();
        }
        return;
    }

    if (text === '/status') {
        const res = await getAntigravityPage();
        if (res.error) {
            bot.sendMessage(chatId, `❌ **Durum: Bağlantı Yok**\n${res.error}`, { parse_mode: 'Markdown' });
        } else {
            bot.sendMessage(chatId, `✅ **Durum: Masaüstü Uygulamasına Bağlı**\n⚡ **Otomatik Onay:** ${AUTO_APPROVE ? 'AÇIK' : 'KAPALI (Butonlu)'}`, { parse_mode: 'Markdown' });
            res.browser.disconnect();
        }
        return;
    }

    // Normal Mesaj: Masaüstü Arayüzüne Yaz
    const statusMsg = await bot.sendMessage(chatId, '⏳ *Masaüstü uygulamasına iletiliyor ve yanıt bekleniyor...*', { parse_mode: 'Markdown' });
    const res = await getAntigravityPage();

    if (res.error) {
        bot.editMessageText(`❌ **Bağlantı Hatası:**\n\n${res.error}\n\nLütfen Antigravity masaüstü uygulamasını uzaktan kumanda modunda başlattığınızdan emin olun.`, {
            chat_id: chatId,
            message_id: statusMsg.message_id,
            parse_mode: 'Markdown'
        });
        return;
    }

    try {
        const { browser, page } = res;

        const inputSelector = 'textarea, [contenteditable="true"], input[type="text"]';
        await page.waitForSelector(inputSelector, { timeout: 5000 });
        
        await page.focus(inputSelector);
        await page.keyboard.type(text);
        await page.keyboard.press('Enter');

        bot.editMessageText('⚡ *Antigravity masaüstünde yanıt üretiyor...*', {
            chat_id: chatId,
            message_id: statusMsg.message_id,
            parse_mode: 'Markdown'
        });

        await new Promise(r => setTimeout(r, 3000));
        
        await checkAndHandleApprovals(page, chatId);

        await sendScreenshot(bot, chatId, page, '✅ İşlem masaüstü uygulamanıza iletildi. Ekran çıktısı yukarıdadır.');
        await bot.deleteMessage(chatId, statusMsg.message_id);

        browser.disconnect();
    } catch (err) {
        bot.editMessageText(`❌ **İşlem Hatası:** ${err.message}`, {
            chat_id: chatId,
            message_id: statusMsg.message_id
        });
    }
});
