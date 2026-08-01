function markdownToTelegramHTML(md) {
  if (!md) return '';
  let html = md;

  // Code block
  html = html.replace(/```[\w]*\n([\s\S]*?)```/g, '<pre>$1</pre>');

  // Inline code
  html = html.replace(/`(.+?)`/g, '<code>$1</code>');

  // Headers
  html = html.replace(/^### (.+)$/gm, '<b>$1</b>');
  html = html.replace(/^## (.+)$/gm, '<b>━━ $1 ━━</b>');
  html = html.replace(/^# (.+)$/gm, '<b>══ $1 ══</b>');

  // Bold & Italic
  html = html.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  html = html.replace(/\*(.+?)\*/g, '<i>$1</i>');

  // Lists
  html = html.replace(/^- \[x\] (.+)$/gm, '✅ $1');
  html = html.replace(/^- \[ \] (.+)$/gm, '☐ $1');
  html = html.replace(/^- (.+)$/gm, '• $1');

  // Links
  html = html.replace(/\[(.+?)\]\((.+?)\)/g, '$1');

  return html;
}

module.exports = {
  markdownToTelegramHTML
};
