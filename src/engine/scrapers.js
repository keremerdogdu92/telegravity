const selectors = require('./selectors');

async function getApprovalButtons(page) {
  try {
    return await page.evaluate((btnSel, keywords) => {
      const allElements = Array.from(document.querySelectorAll(btnSel));
      const approvalBtns = [];
      allElements.forEach((el, index) => {
        const txt = (el.innerText || el.textContent || '').trim();
        const lower = txt.toLowerCase();
        if (keywords.some(k => lower.includes(k))) {
          approvalBtns.push({
            idx: index,
            text: txt
          });
        }
      });
      return approvalBtns;
    }, selectors.ALL_BUTTONS, selectors.APPROVAL_KEYWORDS);
  } catch (err) {
    return [];
  }
}

async function getQuestionModal(page) {
  if (!page) return { found: false };
  try {
    return await page.evaluate(() => {
      const modalContainers = Array.from(document.querySelectorAll('[role="dialog"], [class*="modal"], [class*="dialog"], [class*="question"]'));
      if (modalContainers.length === 0) return { found: false };

      const modal = modalContainers[modalContainers.length - 1];

      // Soru başlığını bul
      const titleEl = modal.querySelector('h1, h2, h3, h4, [class*="title"], [class*="header"], p');
      const questionText = titleEl ? (titleEl.innerText || titleEl.textContent || '').trim() : 'Soru:';

      const radios = Array.from(modal.querySelectorAll('input[type="radio"]'));
      const checkboxes = Array.from(modal.querySelectorAll('input[type="checkbox"]'));

      const isMultiSelect = checkboxes.length > 0;
      const inputs = isMultiSelect ? checkboxes : radios;

      if (inputs.length === 0) return { found: false };

      const options = inputs.map((input, idx) => {
        const label = input.closest('label') || input.parentElement;
        const text = label ? (label.innerText || label.textContent || '').trim() : `Option ${idx + 1}`;
        return {
          text,
          selected: input.checked,
          index: idx
        };
      });

      return {
        found: true,
        question: questionText,
        options,
        isMultiSelect
      };
    });
  } catch (e) {
    return { found: false };
  }
}

async function getHierarchicalProjectsAndThreads(page) {
  if (!page) return [];
  try {
    return await page.evaluate(() => {
      const projects = [
        { name: 'Fisora', threads: [] },
        { name: 'Medikal-Production', threads: [] }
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

module.exports = {
  getApprovalButtons,
  getQuestionModal,
  getHierarchicalProjectsAndThreads
};
