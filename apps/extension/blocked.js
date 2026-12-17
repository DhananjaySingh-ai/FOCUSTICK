const params = new URLSearchParams(location.search);
document.getElementById('reason').textContent = params.get('reason') || 'Blocked by rule';
document.getElementById('target').textContent = params.get('target') || '';
document.getElementById('backBtn').addEventListener('click', () => {
  window.history.length > 2 ? window.history.go(-2) : window.close();
});
