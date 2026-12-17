async function request(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.detail || 'Request failed');
  return data;
}
export function fetchDashboardStats() { return request('/api/dashboard/stats'); }
export function fetchCases(status) {
  return request('/api/cases' + (status ? '?status=' + encodeURIComponent(status) : ''));
}
export function approveCase(id, decision) {
  return request('/api/cases/' + encodeURIComponent(id) + '/approve', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(decision)
  });
}
export async function streamChat({customerId, message}, callbacks) {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({customer_id:customerId,message})
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Chat request failed');
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    for (;;) {
      const {value, done} = await reader.read();
      pending += decoder.decode(value, {stream:!done}).replace(/\r\n/g,'\n');
      let boundary;
      while ((boundary = pending.indexOf('\n\n')) >= 0) {
        const block = pending.slice(0, boundary);
        pending = pending.slice(boundary + 2);
        const lines = block.split('\n');
        const event = lines.find(line => line.startsWith('event:'))?.slice(6).trim();
        const raw = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
        if (!raw) continue;
        const data = JSON.parse(raw);
        if (event === 'trace') callbacks.onTrace?.(data);
        if (event === 'response') callbacks.onResponse?.(data);
        if (event === 'error') throw new Error(data.error || data.message);
      }
      if (done) break;
    }
    callbacks.onDone?.();
  } catch (error) { callbacks.onError?.(error); }
}
