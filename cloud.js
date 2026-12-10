const FluixCloud = {
  // Paste your free Firebase Realtime Database URL below for live cross-device sync
  // Example: "https://your-project-id-default-rtdb.firebaseio.com"
  FIREBASE_DB_URL: "",

  generateSyncCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "FLUIX-";
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  },

  async saveProject(syncCode, filesObject) {
    const payload = {
      updatedAt: new Date().toISOString(),
      files: filesObject,
    };

    localStorage.setItem(`fluix_project_${syncCode}`, JSON.stringify(payload));

    if (this.FIREBASE_DB_URL) {
      const res = await fetch(`${this.FIREBASE_DB_URL}/projects/${syncCode}.json`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Cloud sync failed");
      return "Cloud Synced";
    }
    return "Saved Locally";
  },

  async loadProject(syncCode) {
    if (this.FIREBASE_DB_URL) {
      try {
        const res = await fetch(`${this.FIREBASE_DB_URL}/projects/${syncCode}.json`);
        const data = await res.json();
        if (data && data.files) return data.files;
      } catch (err) {
        console.warn("Cloud fetch failed, falling back to local:", err);
      }
    }

    const local = localStorage.getItem(`fluix_project_${syncCode}`);
    if (local) {
      return JSON.parse(local).files;
    }
    return null;
  },
};