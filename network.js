class NetworkManager {
  constructor() {
    this.playerId = "p_" + Math.random().toString(36).slice(2, 9);
    this.roomCode = null;
    this.channel = null;
    this.peers = new Map();
    this.onUpdate = null;
    this.lastSend = 0;
  }

  connect(roomCode, name, color) {
    this.disconnect();
    this.roomCode = (roomCode || "").trim().toUpperCase();
    if (!this.roomCode) return;

    this.channel = new BroadcastChannel(`hill_climb_room_${this.roomCode}`);
    this.channel.onmessage = (event) => {
      const msg = event.data;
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
    };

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

  disconnect() {
    if (this.channel) {
      try {
        this.channel.postMessage({ type: "leave", id: this.playerId });
        this.channel.close();
      } catch (e) {}
      this.channel = null;
    }
    this.peers.clear();
  }

  broadcastState(state, force = false) {
    if (!this.channel) return;
    const now = Date.now();
    if (!force && now - this.lastSend < 50) return; // ~20 Hz
    this.lastSend = now;

    this.channel.postMessage({
      type: "state",
      id: this.playerId,
      payload: state
    });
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
