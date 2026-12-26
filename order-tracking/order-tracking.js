/**
 * Order Tracking Controller
 */

const OrderTracker = {
  init() {
    this.renderRecentOrders();
    // Check url params for ref
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref) {
      const input = document.getElementById('tracking-input');
      if (input) input.value = ref;
      this.lookup(ref);
    }
  },

  renderRecentOrders() {
    try {
      const pastOrders = JSON.parse(localStorage.getItem('naijaplay_orders') || '[]');
      const wrap = document.getElementById('recent-orders-wrap');
      const pills = document.getElementById('recent-orders-pills');
      if (!wrap || !pills || pastOrders.length === 0) return;

      wrap.style.display = 'block';
      pills.innerHTML = pastOrders.map(o => `
        <button class="chip" style="padding:4px 10px; font-size:0.75rem;" onclick="OrderTracker.lookup('${o.ref}')">
          ${o.ref}
        </button>
      `).join('');
    } catch (e) {
      console.error(e);
    }
  },

  getSavedOrders() {
    try {
      return JSON.parse(localStorage.getItem('naijaplay_orders') || '[]');
    } catch (e) {
      return [];
    }
  },

  findOrder(ref) {
    const needle = String(ref || '').trim().toUpperCase();
    if (!needle) return null;
    return this.getSavedOrders().find(order => {
      const saved = String(order.ref || '').toUpperCase();
      return saved === needle || saved.endsWith(needle) || saved.replace(/[^0-9]/g, '') === needle.replace(/[^0-9]/g, '');
    }) || null;
  },

  lookup(specifiedRef) {
    const input = document.getElementById('tracking-input');
    let ref = specifiedRef || input?.value.trim();
    if (!ref) {
      showToast('Please enter an order reference number');
      return;
    }

    if (!ref.startsWith('NG-REQ-') && /^\d+$/.test(ref)) {
      ref = `NG-REQ-${ref}`;
    }

    if (input) input.value = ref;

    const container = document.getElementById('tracking-result-container');
    if (!container) return;

    const order = this.findOrder(ref);
    if (!order) {
      container.innerHTML = `
        <div class="card card-elevated">
          <div style="display:flex; align-items:center; gap:10px; margin-bottom:10px;">
            <span class="badge" style="background:rgba(239,68,68,0.12); color:#ef4444; border:1px solid rgba(239,68,68,0.3);">NOT FOUND</span>
            <strong style="font-size:0.95rem;">${ref}</strong>
          </div>
          <p style="font-size:0.86rem; color:var(--text-secondary); margin-bottom:12px;">
            No request with this reference is saved on this phone. Check the code in your WhatsApp message, or send it to us and we will check the shop records.
          </p>
          <button class="btn btn-whatsapp btn-full btn-sm" onclick="openWhatsApp('Hi Legend Games, please check the status of request ${ref}')">
            💬 Ask us about this request
          </button>
        </div>
      `;
      container.scrollIntoView({ block: 'nearest' });
      return;
    }

    const status = String(order.status || 'Pending WhatsApp Confirmation');
    const confirmed = /confirmed|preparing|ready|completed|delivered/i.test(status);
    const placed = order.date ? new Date(order.date).toLocaleString([], { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Saved on this phone';
    const itemCount = Array.isArray(order.items) ? order.items.length : 0;
    const total = typeof formatNaira === 'function' ? formatNaira(order.total || 0) : `₦${order.total || 0}`;

    container.innerHTML = `
      <div class="card card-elevated">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <div>
            <span style="font-size:0.72rem; color:var(--text-muted); text-transform:uppercase; font-weight:700;">Reference</span>
            <h3 style="font-family:var(--font-heading); font-size:1.2rem; color:var(--accent-primary);">${order.ref}</h3>
          </div>
          <span class="badge ${confirmed ? 'badge-green' : 'badge-gold'}'>${confirmed ? 'IN PREPARATION' : 'AWAITING CONFIRMATION'}</span>
        </div>

        <div style="display:grid; gap:6px; font-size:0.82rem; color:var(--text-secondary); margin-bottom:14px;">
          <span><strong style="color:var(--text-primary);">Placed:</strong> ${placed}</span>
          <span><strong style="color:var(--text-primary);">Items:</strong> ${itemCount}</span>
          <span><strong style="color:var(--text-primary);">Estimated total:</strong> ${total}</span>
        </div>

        <!-- Timeline Steps -->
        <div class="tracking-timeline">
          <div class="timeline-step completed">
            <div class="timeline-dot"></div>
            <strong>1. Request Submitted</strong>
            <span>Items received by shop system</span>
          </div>
          <div class="timeline-step ${confirmed ? 'completed' : 'active'}">
            <div class="timeline-dot"></div>
            <strong>2. WhatsApp Price Confirmation</strong>
            <span>Verified availability and agreed on meetup price</span>
          </div>
          <div class="timeline-step ${confirmed ? 'active' : ''}">
            <div class="timeline-dot"></div>
            <strong>3. Preparing Hardware &amp; Game Loading</strong>
            <span>Testing console &amp; packaging for meetup</span>
          </div>
          <div class="timeline-step">
            <div class="timeline-dot"></div>
            <strong>4. Meetup Handover &amp; Payment</strong>
            <span>Meet at safe public location in Ogbate, Enugu, inspect and pay</span>
          </div>
        </div>

        <button class="btn btn-secondary btn-full btn-sm" style="margin-top:12px;" onclick="OrderTracker.copyRef('${order.ref}')">
          Copy reference code
        </button>

        <div style="background:var(--bg-card-subtle); border-radius:var(--radius-md); padding:12px; margin-top:16px;">
          <p style="font-size:0.8rem; color:var(--text-secondary);">
            Need a real-time status update or want to modify your request?
          </p>
          <button class="btn btn-whatsapp btn-full btn-sm" style="margin-top:8px;" onclick="openWhatsApp('Hi Legend Games, I am checking the status of request ${order.ref}')">
            💬 Message shop on WhatsApp
          </button>
        </div>
      </div>
    `;
    container.scrollIntoView({ block: 'nearest' });
  },

  copyRef(ref) {
    const done = () => showToast(`Reference ${ref} copied`);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ref).then(done).catch(() => showToast(`Your reference is ${ref}`));
    } else {
      showToast(`Your reference is ${ref}`);
    }
  }
};

document.addEventListener('DOMContentLoaded', () => {
  OrderTracker.init();
});
