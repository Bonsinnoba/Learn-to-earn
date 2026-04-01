import { api } from '../api';

export const syncService = {
    syncTriggered: false,

    async performSync(user) {
        if (this.syncTriggered) return;
        this.syncTriggered = true;

        console.log('🔄 Starting Cloud-to-Local Sync...');
        
        try {
            // 1. Get current local version from existing materials
            const localMaterials = await api.get('/learning');
            const localVersion = localMaterials.reduce((max, m) => Math.max(max, m.content_version || 0), 0);
            
            // 2. Check for updates from the Cloud Proxy
            const response = await api.get(`/sync/resources?version=${localVersion}`);
            
            if (response.updates && response.updates.length > 0) {
                console.log(`📦 Found ${response.updates.length} new updates in the cloud!`);
                
                // 3. UPSERT the updates into the local SQLite database via our backend
                await api.post('/sync/upsert', {
                    updates: response.updates,
                    latest_version: response.latest_version
                });
                
                console.log('✅ Local cache synchronized with cloud.');
                return true; // Indicates updates were applied
            } else {
                console.log('✨ Local cache is already up to date.');
                return false;
            }
        } catch (error) {
            console.error('❌ Sync failed:', error);
            return false;
        } finally {
            this.syncTriggered = false;
        }
    }
};
