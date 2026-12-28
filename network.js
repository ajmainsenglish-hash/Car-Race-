class NetworkManager {
  constructor() {
    this.playerId = "p_" + Math.random().toString(36).slice(2, 9);
    this.roomCode = null;
    this.channel = null;
    this.peers = new Map();
    this.onUpdate = null;
    this.onStatusChange = null;
    this.lastSend = 0;
    this.isIframe = this._detectIframe();
    this.transport = "offline"; // "broadcast" | "iframe-bridge" | "localstorage" | "offline"
    this.hostAlive = false;
    this.lastHostSeen = 0;
    this.heartbeatTimer = null;
    this.storageKey = null;
    this._boundMessageHandler = this._handleWindowMessage.bind(this);
    this._boundStorageHandler = this._handleStorageEvent.bind(this);
  }

  _detectIframe() {
    try {
      return window.self !== window.top;
    } catch (e) {
      return true; // Cross-origin iframe
    }
  }

  _setStatus(transport, message) {
    this.transport = transport;
    if (this.onStatusChange) {
      this.onStatusChange({ transport, message, isIframe: this.isIframe, hostAlive: this.hostAlive });
    }
  }

  connect(roomCode, name, color) {
    this.disconnect();
    this.roomCode = (roomCode || "").trim().toUpperCase();
    if (!this.roomCode) {
      this._setStatus("offline", "Offline mode");
      return;
    }

    const channelName = `hill_climb_room_${this.roomCode}`;
    let boundBroadcast = false;

    // 1. Primary: BroadcastChannel (safe-wrapped for sandboxed iframes)
    if (typeof BroadcastChannel !== "undefined") {
      try {
        this.channel = new BroadcastChannel(channelName);
        this.channel.onmessage = (event) => this._handleIncoming(event.data);
        boundBroadcast = true;
        this._setStatus("broadcast", `Connected to ${this.roomCode} (BroadcastChannel)`);
      } catch (err) {
        this.channel = null;
      }
    }

    // 2. Iframe Host Bridge (Free4Talk App Store postMessage protocol)
    if (this.isIframe) {
      window.addEventListener("message", this._boundMessageHandler);
      this._postToHost({ type: "f4t:join", room: this.roomCode, id: this.playerId, name, color });
      this.hostAlive = true;
      this.lastHostSeen = Date.now();
      if (!boundBroadcast) {
        this._setStatus("iframe-bridge", `Connected to ${this.roomCode} (Iframe Bridge)`);
      }
    }

    // 3. Fallback: localStorage storage event sync (same-origin fallback)
    if (!boundBroadcast) {
      try {
        this.storageKey = `f4t_${channelName}`;
        window.addEventListener("storage", this._boundStorageHandler);
        if (!this.isIframe) {
          this._setStatus("localstorage", `Connected to ${this.roomCode} (Local Sync)`);
        }
      } catch (err) {
        this.storageKey = null;
      }
    }

    // Host disconnect / peer cleanup watchdog
    this.heartbeatTimer = setInterval(() => {
      const now = Date.now();
      if (this.isIframe && this.hostAlive && now - this.lastHostSeen > 8000) {
        this.hostAlive = false;
        this._setStatus(
          this.channel ? "broadcast" : this.storageKey ? "localstorage" : "offline",
          "Host disconnected — continuing seamlessly in fallback mode."
        );
      }
      if (this.onUpdate) this.onUpdate(this.getActivePeers());
    }, 2000);

    this.broadcastState({
      name,
      color,
      x: 120,
      y: 340,
      angle: 0,
      wheelRotation: 0,
      distance: 0,
      crashed: false
    }, true);
  }

  _postToHost(payload) {
    if (!this.isIframe) return;
    try {
      window.parent.postMessage({ source: "hill-climb-f4t", ...payload }, "*");
    } catch (e) {
      this.hostAlive = false;
    }
  }

  _handleWindowMessage(event) {
    const data = event.data;
    if (!data) return;
    if (data.type === "f4t:heartbeat" || data.type === "f4t:pong") {
      this.hostAlive = true;
      this.lastHostSeen = Date.now();
      return;
    }
    if (data.type === "f4t:disconnect") {
      this.hostAlive = false;
      this._setStatus(
        this.channel ? "broadcast" : this.storageKey ? "localstorage" : "offline",
        "Host disconnected — running in standalone fallback mode."
      );
      return;
    }
    if (data.payload && data.id) {
      this.hostAlive = true;
      this.lastHostSeen = Date.now();
      this._handleIncoming(data);
    }
  }

  _handleStorageEvent(event) {
    if (!this.storageKey || event.key !== this.storageKey || !event.newValue) return;
    try {
      const msg = JSON.parse(event.newValue);
      this._handleIncoming(msg);
    } catch (e) {}
  }

  _handleIncoming(msg) {
    if (!msg || msg.id === this.playerId) return;

    if (msg.type === "state") {
      this.peers.set(msg.id, {
        ...msg.payload,
        id: msg.id,
        lastSeen: Date.now()
      });
    } else if (msg.type === "leave") {
      this.peers.delete(msg.id);
    }

    if (this.onUpdate) this.onUpdate(this.getActivePeers());
  }

  disconnect() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.channel) {
      try {
        this.channel.postMessage({ type: "leave", id: this.playerId });
        this.channel.close();
      } catch (e) {}
      this.channel = null;
    }
    if (this.isIframe) {
      this._postToHost({ type: "f4t:leave", room: this.roomCode, id: this.playerId });
      window.removeEventListener("message", this._boundMessageHandler);
    }
    if (this.storageKey) {
      window.removeEventListener("storage", this._boundStorageHandler);
      this.storageKey = null;
    }
    this.hostAlive = false;
    this.peers.clear();
  }

  broadcastState(state, force = false) {
    if (!this.roomCode) return;
    const now = Date.now();
    if (!force && now - this.lastSend < 50) return; // ~20 Hz
    this.lastSend = now;

    const msg = {
      type: "state",
      id: this.playerId,
      room: this.roomCode,
      payload: state
    };

    if (this.channel) {
      try { this.channel.postMessage(msg); } catch (e) {}
    }
    if (this.isIframe && this.hostAlive) {
      this._postToHost(msg);
    }
    if (!this.channel && this.storageKey) {
      try { localStorage.setItem(this.storageKey, JSON.stringify(msg)); } catch (e) {}
    }
  }

  getActivePeers() {
    const now = Date.now();
    for (const [id, peer] of this.peers.entries()) {
      if (now - peer.lastSeen > 4000) {
        this.peers.delete(id);
      }
    }
    return Array.from(this.peers.values());
  }
}

window.NetworkManager = NetworkManager;
---
