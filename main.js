/**
 * Instagram Unfollowers Checker - Website Script
 * Embeds the main script directly for copying
 */

// Script content (embedded)
const scriptCode = `/**
 * Instagram Unfollowers Checker
 * Created by M Sukri - https://www.instagram.com/msukri_03/
 * 
 * Script untuk mengecek siapa yang tidak follow back di Instagram.
 * Jalankan di console browser saat berada di halaman Instagram.
 * 
 * @version 2.0.0
 * @license MIT
 */

(async function() {
    'use strict';

    // ==================== CONFIGURATION ====================
    const CONFIG = {
        delayBetweenRequests: 1000,
        delayAfterBatch: 10000,
        batchSize: 5,
        followersQueryHash: '5aefa9893005572d237da5068082d8ab',
        followingQueryHash: '3dec7e2c57367ef3da3d987d89f9dbc8',
        appId: '936619743392459',
        colors: {
            primary: '#0095f6',
            primaryHover: '#1ba4ff',
            danger: '#ed4956',
            dangerHover: '#ff6b6b',
            success: '#00bf63',
            background: 'rgba(0, 0, 0, 0.85)',
            cardBg: 'rgba(34, 34, 34, 0.95)',
            text: '#ffffff',
            textSecondary: '#a8a8a8',
            border: 'rgba(255, 255, 255, 0.1)'
        }
    };

    class InstagramUnfollowersChecker {
        constructor() {
            this.state = {
                status: 'idle',
                followers: [],
                following: [],
                nonFollowers: [],
                selectedUsers: [],
                progress: { following: 0, followers: 0 },
                isScanning: false
            };
            this.ui = {};
        }

        async init() {
            try {
                if (!window.location.hostname.includes('instagram.com')) {
                    alert('⚠️ Script ini harus dijalankan di instagram.com');
                    return;
                }
                this.createUI();
                this.attachEventListeners();
                this.showWelcomePopup();
                console.log('✅ Instagram Unfollowers Checker initialized');
            } catch (error) {
                console.error('❌ Initialization error:', error);
                this.showNotification('Gagal menginisialisasi: ' + error.message, 'error');
            }
        }

        getUserId() {
            try {
                const match = document.cookie.match(/ds_user_id=(\\d+)/);
                if (match) return match[1];
                if (window._sharedData?.config?.viewerId) return window._sharedData.config.viewerId;
                throw new Error('User ID tidak ditemukan');
            } catch (error) {
                console.error('Error getting user ID:', error);
                return null;
            }
        }

        getUsername() {
            try {
                const match = window.location.pathname.match(/^\\/([a-zA-Z0-9._]+)/);
                if (match) return match[1];
                const metaTag = document.querySelector('meta[property="og:title"]');
                if (metaTag) {
                    const content = metaTag.getAttribute('content');
                    const usernameMatch = content.match(/\\(@([a-zA-Z0-9._]+)\\)/);
                    if (usernameMatch) return usernameMatch[1];
                }
                return null;
            } catch (error) {
                console.error('Error getting username:', error);
                return null;
            }
        }

        getCsrfToken() {
            const match = document.cookie.match(/csrftoken=([^;]+)/);
            return match ? match[1] : null;
        }

        buildGraphQLUrl(type, cursor = null) {
            const userId = this.getUserId();
            if (!userId) throw new Error('User ID tidak ditemukan');
            const queryHash = type === 'following' ? CONFIG.followingQueryHash : CONFIG.followersQueryHash;
            const variables = { id: userId, include_reel: true, fetch_mutual: false, first: 50, after: cursor };
            return \`https://www.instagram.com/graphql/query/?query_hash=\${queryHash}&variables=\${encodeURIComponent(JSON.stringify(variables))}\`;
        }

        async fetchFollowing() {
            let hasNext = true, cursor = null, totalCount = 0;
            while (hasNext && this.state.status === 'scanning') {
                try {
                    const response = await fetch(this.buildGraphQLUrl('following', cursor));
                    if (!response.ok) throw new Error(\`HTTP error! status: \${response.status}\`);
                    const data = await response.json();
                    const edges = data?.data?.user?.edge_follow?.edges || [];
                    const pageInfo = data?.data?.user?.edge_follow?.page_info;
                    if (totalCount === 0) totalCount = data?.data?.user?.edge_follow?.count || 0;
                    edges.forEach(edge => {
                        if (edge?.node) {
                            this.state.following.push({
                                id: edge.node.id,
                                username: edge.node.username,
                                fullName: edge.node.full_name || '',
                                isPrivate: edge.node.is_private || false,
                                isVerified: edge.node.is_verified || false,
                                profilePic: edge.node.profile_pic_url || ''
                            });
                        }
                    });
                    this.state.progress.following = Math.min((this.state.following.length / totalCount) * 100, 100);
                    this.updateProgressUI();
                    hasNext = pageInfo?.has_next_page || false;
                    cursor = pageInfo?.end_cursor || null;
                    await this.sleep(CONFIG.delayBetweenRequests);
                } catch (error) {
                    console.error('Error fetching following:', error);
                    throw error;
                }
            }
        }

        async fetchFollowers() {
            let hasNext = true, cursor = null, totalCount = 0;
            while (hasNext && this.state.status === 'scanning') {
                try {
                    const response = await fetch(this.buildGraphQLUrl('followers', cursor));
                    if (!response.ok) throw new Error(\`HTTP error! status: \${response.status}\`);
                    const data = await response.json();
                    const edges = data?.data?.user?.edge_followed_by?.edges || [];
                    const pageInfo = data?.data?.user?.edge_followed_by?.page_info;
                    if (totalCount === 0) totalCount = data?.data?.user?.edge_followed_by?.count || 0;
                    edges.forEach(edge => {
                        if (edge?.node) {
                            this.state.followers.push({
                                id: edge.node.id,
                                username: edge.node.username,
                                fullName: edge.node.full_name || '',
                                isPrivate: edge.node.is_private || false,
                                isVerified: edge.node.is_verified || false,
                                profilePic: edge.node.profile_pic_url || ''
                            });
                        }
                    });
                    this.state.progress.followers = Math.min((this.state.followers.length / totalCount) * 100, 100);
                    this.updateProgressUI();
                    hasNext = pageInfo?.has_next_page || false;
                    cursor = pageInfo?.end_cursor || null;
                    await this.sleep(CONFIG.delayBetweenRequests);
                } catch (error) {
                    console.error('Error fetching followers:', error);
                    throw error;
                }
            }
        }

        async fetchFollowersREST() {
            const userId = this.getUserId();
            if (!userId) { console.log('User ID not found'); return false; }
            let hasNext = true, maxId = null, iterations = 0;
            const maxIterations = 100;
            console.log('Starting REST API fetch...');
            while (hasNext && this.state.status === 'scanning' && iterations < maxIterations) {
                iterations++;
                try {
                    let url = \`https://www.instagram.com/api/v1/friendships/\${userId}/followers/?count=50\`;
                    if (maxId) url += \`&max_id=\${maxId}\`;
                    console.log(\`REST iteration \${iterations}, got \${this.state.followers.length} so far\`);
                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 10000);
                    const response = await fetch(url, {
                        headers: { 'X-IG-App-ID': CONFIG.appId, 'X-Requested-With': 'XMLHttpRequest', 'Accept': 'application/json' },
                        credentials: 'include',
                        signal: controller.signal
                    });
                    clearTimeout(timeoutId);
                    if (!response.ok) { console.log(\`REST failed: \${response.status}\`); return false; }
                    const contentType = response.headers.get('content-type');
                    if (!contentType || !contentType.includes('application/json')) { console.log('Not JSON'); return false; }
                    const data = await response.json();
                    if (data.status === 'fail') { console.log('API error:', data.message); return false; }
                    const users = data?.users || [];
                    console.log(\`Got \${users.length} users in batch\`);
                    if (users.length === 0 && !data?.next_max_id) { hasNext = false; break; }
                    users.forEach(user => {
                        if (user && user.username) {
                            this.state.followers.push({
                                id: user.pk?.toString() || user.id?.toString(),
                                username: user.username,
                                fullName: user.full_name || '',
                                isPrivate: user.is_private || false,
                                isVerified: user.is_verified || false,
                                profilePic: user.profile_pic_url || ''
                            });
                        }
                    });
                    const estimatedTotal = Math.max(this.state.following.length, this.state.followers.length, 100);
                    this.state.progress.followers = Math.min((this.state.followers.length / estimatedTotal) * 100, 99);
                    this.updateProgressUI();
                    hasNext = data?.next_max_id ? true : false;
                    maxId = data?.next_max_id || null;
                    await this.sleep(CONFIG.delayBetweenRequests);
                } catch (error) {
                    if (error.name === 'AbortError') console.log('REST timed out');
                    else console.error('REST error:', error);
                    return false;
                }
            }
            console.log(\`REST complete. Total: \${this.state.followers.length}\`);
            this.state.progress.followers = 100;
            this.updateProgressUI();
            return this.state.followers.length > 0;
        }

        findNonFollowers() {
            const followerIds = new Set(this.state.followers.map(f => f.id));
            this.state.nonFollowers = this.state.following.filter(user => !followerIds.has(user.id));
            console.log(\`Found \${this.state.nonFollowers.length} non-followers out of \${this.state.following.length} following, \${this.state.followers.length} followers\`);
        }

        async unfollowUser(user) {
            const csrfToken = this.getCsrfToken();
            const response = await fetch(\`https://www.instagram.com/web/friendships/\${user.id}/unfollow/\`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-CSRFToken': csrfToken },
                credentials: 'include'
            });
            if (!response.ok) throw new Error(\`Gagal unfollow \${user.username}\`);
            return true;
        }

        async startScan() {
            try {
                this.state.status = 'scanning';
                this.state.following = [];
                this.state.followers = [];
                this.state.nonFollowers = [];
                this.state.selectedUsers = [];
                this.state.progress = { following: 0, followers: 0 };
                this.updateButtonStates(true);
                this.updateProgressUI();
                
                console.log('Fetching following...');
                await this.fetchFollowing();
                console.log(\`Found \${this.state.following.length} following\`);
                this.updateStatsUI();
                
                if (this.state.status === 'stopped') { this.showPartialResults(); return; }
                
                console.log('Fetching followers (REST API)...');
                const restSuccess = await this.fetchFollowersREST();
                if (!restSuccess && this.state.status === 'scanning') {
                    console.log('REST failed, trying GraphQL...');
                    this.state.followers = [];
                    await this.fetchFollowers();
                }
                console.log(\`Found \${this.state.followers.length} followers\`);
                
                this.findNonFollowers();
                this.state.status = 'idle';
                this.updateButtonStates(false);
                this.updateStatsUI();
                this.renderUserList();
                this.showNotification(\`Scan selesai! Ditemukan \${this.state.nonFollowers.length} non-followers\`, 'success');
            } catch (error) {
                console.error('Scan error:', error);
                this.state.status = 'idle';
                this.updateButtonStates(false);
                if (this.state.following.length > 0 || this.state.followers.length > 0) {
                    this.findNonFollowers();
                    this.updateStatsUI();
                    this.renderUserList();
                }
                this.showNotification('Gagal melakukan scan: ' + error.message, 'error');
            }
        }

        showPartialResults() {
            this.findNonFollowers();
            this.state.status = 'idle';
            this.updateButtonStates(false);
            this.updateStatsUI();
            this.renderUserList();
            this.showNotification(\`Scan dihentikan. Following: \${this.state.following.length}, Followers: \${this.state.followers.length}, Non-followers: \${this.state.nonFollowers.length}\`, 'warning');
        }

        stopScan() {
            console.log('Stop requested:', { following: this.state.following.length, followers: this.state.followers.length });
            this.state.status = 'stopped';
            setTimeout(() => { if (this.state.following.length > 0 || this.state.followers.length > 0) this.showPartialResults(); }, 500);
        }

        async startBatchUnfollow() {
            const selectedUsers = this.state.selectedUsers;
            if (selectedUsers.length === 0) {
                this.showNotification('Pilih user terlebih dahulu', 'warning');
                return;
            }
            if (!confirm(\`Unfollow \${selectedUsers.length} user yang dipilih?\`)) return;
            let successCount = 0, failCount = 0;
            for (let i = 0; i < selectedUsers.length; i++) {
                const user = selectedUsers[i];
                try {
                    await this.unfollowUser(user);
                    successCount++;
                    this.state.following = this.state.following.filter(u => u.id !== user.id);
                    this.state.nonFollowers = this.state.nonFollowers.filter(u => u.id !== user.id);
                    this.state.progress.following = ((i + 1) / selectedUsers.length) * 100;
                    this.updateProgressUI();
                    await this.sleep(CONFIG.delayBetweenRequests);
                    if ((i + 1) % CONFIG.batchSize === 0 && i < selectedUsers.length - 1) {
                        await this.sleep(CONFIG.delayAfterBatch);
                    }
                } catch (error) {
                    console.error(\`Failed to unfollow \${user.username}:\`, error);
                    failCount++;
                }
            }
            this.state.selectedUsers = [];
            this.updateStatsUI();
            this.renderUserList();
            this.showNotification(\`Unfollow selesai! Berhasil: \${successCount}, Gagal: \${failCount}\`, successCount > 0 ? 'success' : 'error');
        }

        async copyUserList() {
            const nonFollowers = this.state.nonFollowers;
            if (nonFollowers.length === 0) {
                this.showNotification('Tidak ada user untuk di-copy', 'warning');
                return;
            }
            const list = nonFollowers.map(user => {
                const badges = [user.isVerified ? '✔' : '', user.isPrivate ? '🔒' : ''].filter(Boolean).join(' ');
                return \`@\${user.username} \${badges}\`.trim();
            }).join('\\n');
            try {
                await navigator.clipboard.writeText(list);
                this.showNotification('List berhasil di-copy ke clipboard!', 'success');
            } catch (error) {
                console.error('Copy failed:', error);
                this.showNotification('Gagal copy ke clipboard', 'error');
            }
        }

        createUI() {
            const existing = document.getElementById('iuc-container');
            if (existing) existing.remove();
            const container = document.createElement('div');
            container.id = 'iuc-container';
            container.innerHTML = this.getMainUIHTML();
            const style = document.createElement('style');
            style.textContent = this.getStyles();
            document.head.appendChild(style);
            document.body.appendChild(container);
            this.cacheUIElements();
        }

        getMainUIHTML() {
            return \`
                <div class="iuc-panel">
                    <div class="iuc-header">
                        <h3>Instagram Unfollowers Checker</h3>
                        <span class="iuc-close" id="iuc-close">×</span>
                    </div>
                    <div class="iuc-content">
                        <div class="iuc-stats">
                            <div class="iuc-stat-box">
                                <span class="iuc-stat-label">Following</span>
                                <span class="iuc-stat-value" id="iuc-following-count">0</span>
                            </div>
                            <div class="iuc-stat-box">
                                <span class="iuc-stat-label">Followers</span>
                                <span class="iuc-stat-value" id="iuc-followers-count">0</span>
                            </div>
                            <div class="iuc-stat-box iuc-stat-highlight">
                                <span class="iuc-stat-label">Non-Followers</span>
                                <span class="iuc-stat-value" id="iuc-nonfollowers-count">0</span>
                            </div>
                        </div>
                        <div class="iuc-progress-section">
                            <div class="iuc-progress-item">
                                <span>Following</span>
                                <div class="iuc-progress-bar"><div class="iuc-progress-fill" id="iuc-following-progress"></div></div>
                                <span id="iuc-following-percent">0%</span>
                            </div>
                            <div class="iuc-progress-item">
                                <span>Followers</span>
                                <div class="iuc-progress-bar"><div class="iuc-progress-fill iuc-progress-secondary" id="iuc-followers-progress"></div></div>
                                <span id="iuc-followers-percent">0%</span>
                            </div>
                        </div>
                        <div class="iuc-actions">
                            <button class="iuc-btn iuc-btn-primary" id="iuc-start-btn">🔍 Start Scan</button>
                            <button class="iuc-btn iuc-btn-secondary" id="iuc-stop-btn" disabled>⏹ Stop</button>
                        </div>
                        <div class="iuc-select-all">
                            <label class="iuc-checkbox-label"><input type="checkbox" id="iuc-select-all"><span>Pilih Semua</span></label>
                            <span id="iuc-selected-count"></span>
                        </div>
                        <div class="iuc-user-list" id="iuc-user-list"><div class="iuc-empty-state">Klik "Start Scan" untuk memulai</div></div>
                        <div class="iuc-bottom-actions">
                            <button class="iuc-btn iuc-btn-danger" id="iuc-unfollow-btn" disabled>❌ Unfollow Terpilih</button>
                            <button class="iuc-btn iuc-btn-secondary" id="iuc-copy-btn">📋 Copy List</button>
                        </div>
                    </div>
                    <div class="iuc-footer"><span>Created by <a href="https://instagram.com/msukri_03" target="_blank">@msukri_03</a></span></div>
                </div>
            \`;
        }

        getStyles() {
            return \`
                #iuc-container{position:fixed;top:0;left:0;width:100%;height:100%;background:\${CONFIG.colors.background};backdrop-filter:blur(5px);z-index:99999;display:flex;justify-content:center;align-items:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;animation:iuc-fadeIn .3s ease}
                @keyframes iuc-fadeIn{from{opacity:0}to{opacity:1}}
                @keyframes iuc-slideIn{from{transform:translateY(-20px);opacity:0}to{transform:translateY(0);opacity:1}}
                .iuc-panel{background:\${CONFIG.colors.cardBg};border-radius:16px;width:90%;max-width:500px;max-height:90vh;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.5);animation:iuc-slideIn .3s ease}
                .iuc-header{display:flex;justify-content:space-between;align-items:center;padding:20px;border-bottom:1px solid \${CONFIG.colors.border}}
                .iuc-header h3{margin:0;color:\${CONFIG.colors.text};font-size:18px;font-weight:600}
                .iuc-close{font-size:28px;cursor:pointer;color:\${CONFIG.colors.textSecondary};transition:color .2s}
                .iuc-close:hover{color:\${CONFIG.colors.danger}}
                .iuc-content{padding:20px;max-height:calc(90vh - 140px);overflow-y:auto}
                .iuc-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:20px}
                .iuc-stat-box{background:rgba(255,255,255,.05);border-radius:12px;padding:16px;text-align:center}
                .iuc-stat-highlight{background:rgba(237,73,86,.15);border:1px solid rgba(237,73,86,.3)}
                .iuc-stat-label{display:block;font-size:12px;color:\${CONFIG.colors.textSecondary};margin-bottom:8px}
                .iuc-stat-value{display:block;font-size:24px;font-weight:700;color:\${CONFIG.colors.text}}
                .iuc-stat-highlight .iuc-stat-value{color:\${CONFIG.colors.danger}}
                .iuc-progress-section{margin-bottom:20px}
                .iuc-progress-item{display:flex;align-items:center;gap:12px;margin-bottom:10px;font-size:13px;color:\${CONFIG.colors.textSecondary}}
                .iuc-progress-item span:first-child{width:70px}
                .iuc-progress-item span:last-child{width:40px;text-align:right}
                .iuc-progress-bar{flex:1;height:8px;background:rgba(255,255,255,.1);border-radius:4px;overflow:hidden}
                .iuc-progress-fill{height:100%;width:0%;background:\${CONFIG.colors.primary};border-radius:4px;transition:width .3s ease}
                .iuc-progress-secondary{background:\${CONFIG.colors.success}}
                .iuc-actions{display:flex;gap:12px;margin-bottom:20px}
                .iuc-btn{flex:1;padding:14px 20px;border:none;border-radius:10px;font-size:14px;font-weight:600;cursor:pointer;transition:all .2s;display:flex;align-items:center;justify-content:center;gap:8px}
                .iuc-btn:disabled{opacity:.5;cursor:not-allowed}
                .iuc-btn-primary{background:\${CONFIG.colors.primary};color:#fff}
                .iuc-btn-primary:hover:not(:disabled){background:\${CONFIG.colors.primaryHover}}
                .iuc-btn-secondary{background:rgba(255,255,255,.1);color:\${CONFIG.colors.text}}
                .iuc-btn-secondary:hover:not(:disabled){background:rgba(255,255,255,.15)}
                .iuc-btn-danger{background:\${CONFIG.colors.danger};color:#fff}
                .iuc-btn-danger:hover:not(:disabled){background:\${CONFIG.colors.dangerHover}}
                .iuc-select-all{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;padding:10px 0;border-bottom:1px solid \${CONFIG.colors.border}}
                .iuc-checkbox-label{display:flex;align-items:center;gap:10px;cursor:pointer;color:\${CONFIG.colors.text};font-size:14px}
                .iuc-checkbox-label input{width:18px;height:18px;cursor:pointer}
                #iuc-selected-count{font-size:13px;color:\${CONFIG.colors.primary};font-weight:600}
                .iuc-user-list{max-height:300px;overflow-y:auto;margin-bottom:20px;border-radius:10px;background:rgba(0,0,0,.2)}
                .iuc-user-list::-webkit-scrollbar{width:6px}
                .iuc-user-list::-webkit-scrollbar-track{background:transparent}
                .iuc-user-list::-webkit-scrollbar-thumb{background:rgba(255,255,255,.2);border-radius:3px}
                .iuc-empty-state{padding:40px;text-align:center;color:\${CONFIG.colors.textSecondary};font-size:14px}
                .iuc-user-item{display:flex;align-items:center;padding:12px 16px;gap:12px;transition:background .2s;border-bottom:1px solid rgba(255,255,255,.05)}
                .iuc-user-item:last-child{border-bottom:none}
                .iuc-user-item:hover{background:rgba(255,255,255,.05)}
                .iuc-user-item.selected{background:rgba(0,149,246,.1)}
                .iuc-user-item input[type="checkbox"]{width:18px;height:18px;cursor:pointer}
                .iuc-user-avatar{width:44px;height:44px;border-radius:50%;object-fit:cover;border:2px solid rgba(255,255,255,.1)}
                .iuc-user-info{flex:1;min-width:0}
                .iuc-username{font-size:14px;font-weight:600;color:\${CONFIG.colors.text};display:flex;align-items:center;gap:6px}
                .iuc-fullname{font-size:12px;color:\${CONFIG.colors.textSecondary};margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
                .iuc-badge{font-size:12px;padding:2px 6px;border-radius:4px;font-weight:500}
                .iuc-badge-verified{background:\${CONFIG.colors.primary};color:#fff}
                .iuc-badge-private{background:rgba(255,255,255,.1);color:\${CONFIG.colors.textSecondary}}
                .iuc-bottom-actions{display:flex;gap:12px}
                .iuc-footer{padding:16px 20px;text-align:center;border-top:1px solid \${CONFIG.colors.border};font-size:12px;color:\${CONFIG.colors.textSecondary}}
                .iuc-footer a{color:\${CONFIG.colors.primary};text-decoration:none}
                .iuc-footer a:hover{text-decoration:underline}
                .iuc-notification{position:fixed;top:20px;right:20px;padding:16px 24px;border-radius:10px;color:#fff;font-size:14px;font-weight:500;z-index:100000;animation:iuc-slideIn .3s ease;display:flex;align-items:center;gap:10px;max-width:350px}
                .iuc-notification.success{background:\${CONFIG.colors.success}}
                .iuc-notification.error{background:\${CONFIG.colors.danger}}
                .iuc-notification.warning{background:#ff9500}
                .iuc-welcome-popup{position:fixed;top:0;left:0;width:100%;height:100%;background:\${CONFIG.colors.background};backdrop-filter:blur(10px);z-index:100001;display:flex;justify-content:center;align-items:center}
                .iuc-welcome-content{background:\${CONFIG.colors.cardBg};border-radius:20px;padding:40px;max-width:450px;text-align:center;animation:iuc-slideIn .4s ease}
                .iuc-welcome-content h2{color:\${CONFIG.colors.text};margin-bottom:16px;font-size:24px}
                .iuc-welcome-content p{color:\${CONFIG.colors.textSecondary};line-height:1.6;margin-bottom:24px;font-size:14px}
                .iuc-welcome-content .iuc-btn{width:100%}
            \`;
        }

        cacheUIElements() {
            this.ui = {
                container: document.getElementById('iuc-container'),
                closeBtn: document.getElementById('iuc-close'),
                startBtn: document.getElementById('iuc-start-btn'),
                stopBtn: document.getElementById('iuc-stop-btn'),
                unfollowBtn: document.getElementById('iuc-unfollow-btn'),
                copyBtn: document.getElementById('iuc-copy-btn'),
                selectAllCheckbox: document.getElementById('iuc-select-all'),
                selectedCount: document.getElementById('iuc-selected-count'),
                userList: document.getElementById('iuc-user-list'),
                followingCount: document.getElementById('iuc-following-count'),
                followersCount: document.getElementById('iuc-followers-count'),
                nonFollowersCount: document.getElementById('iuc-nonfollowers-count'),
                followingProgress: document.getElementById('iuc-following-progress'),
                followersProgress: document.getElementById('iuc-followers-progress'),
                followingPercent: document.getElementById('iuc-following-percent'),
                followersPercent: document.getElementById('iuc-followers-percent')
            };
        }

        attachEventListeners() {
            this.ui.closeBtn.onclick = () => this.close();
            this.ui.startBtn.onclick = () => this.startScan();
            this.ui.stopBtn.onclick = () => this.stopScan();
            this.ui.unfollowBtn.onclick = () => this.startBatchUnfollow();
            this.ui.copyBtn.onclick = () => this.copyUserList();
            this.ui.selectAllCheckbox.onchange = (e) => {
                if (e.target.checked) {
                    this.state.selectedUsers = [...this.state.nonFollowers];
                } else {
                    this.state.selectedUsers = [];
                }
                this.renderUserList();
                this.updateSelectedCount();
            };
        }

        showWelcomePopup() {
            const popup = document.createElement('div');
            popup.className = 'iuc-welcome-popup';
            popup.id = 'iuc-welcome-popup';
            popup.innerHTML = \`
                <div class="iuc-welcome-content">
                    <h2>🔍 Instagram Unfollowers Checker</h2>
                    <p>Cek siapa yang tidak follow back akunmu dengan aman.<br><br><strong>⚠️ Tips Keamanan:</strong><br>• Jangan unfollow lebih dari 100 akun per hari<br>• Gunakan fitur copy list untuk unfollow manual<br>• Beri jeda 30 menit setelah batch unfollow</p>
                    <button class="iuc-btn iuc-btn-primary" id="iuc-welcome-start">🚀 Mulai Sekarang</button>
                </div>
            \`;
            document.body.appendChild(popup);
            document.getElementById('iuc-welcome-start').onclick = () => {
                popup.style.animation = 'iuc-fadeIn 0.3s ease reverse';
                setTimeout(() => popup.remove(), 300);
            };
        }

        updateProgressUI() {
            const { following, followers } = this.state.progress;
            this.ui.followingProgress.style.width = \`\${following}%\`;
            this.ui.followersProgress.style.width = \`\${followers}%\`;
            this.ui.followingPercent.textContent = \`\${Math.round(following)}%\`;
            this.ui.followersPercent.textContent = \`\${Math.round(followers)}%\`;
        }

        updateStatsUI() {
            this.ui.followingCount.textContent = this.state.following.length;
            this.ui.followersCount.textContent = this.state.followers.length;
            this.ui.nonFollowersCount.textContent = this.state.nonFollowers.length;
        }

        updateButtonStates(isScanning) {
            this.ui.startBtn.disabled = isScanning;
            this.ui.stopBtn.disabled = !isScanning;
            this.ui.unfollowBtn.disabled = isScanning || this.state.selectedUsers.length === 0;
        }

        updateSelectedCount() {
            const count = this.state.selectedUsers.length;
            this.ui.selectedCount.textContent = count > 0 ? \`(\${count} dipilih)\` : '';
            this.ui.unfollowBtn.disabled = count === 0;
        }

        renderUserList() {
            const container = this.ui.userList;
            const users = this.state.nonFollowers;
            const defaultAvatar = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#666"><circle cx="12" cy="8" r="4"/><path d="M12 14c-4.42 0-8 1.79-8 4v2h16v-2c0-2.21-3.58-4-8-4z"/></svg>');
            if (users.length === 0) {
                container.innerHTML = \`<div class="iuc-empty-state">\${this.state.status === 'idle' && this.state.following.length === 0 ? 'Klik "Start Scan" untuk memulai' : 'Tidak ada non-followers ditemukan 🎉'}</div>\`;
                return;
            }
            container.innerHTML = users.map(user => {
                const isSelected = this.state.selectedUsers.some(u => u.id === user.id);
                const avatarSrc = user.profilePic || defaultAvatar;
                return \`<div class="iuc-user-item \${isSelected ? 'selected' : ''}" data-user-id="\${user.id}"><input type="checkbox" \${isSelected ? 'checked' : ''}><img class="iuc-user-avatar" src="\${avatarSrc}" alt="\${user.username}" data-default="\${defaultAvatar}"><div class="iuc-user-info"><div class="iuc-username">@\${user.username}\${user.isVerified ? '<span class="iuc-badge iuc-badge-verified">✓</span>' : ''}\${user.isPrivate ? '<span class="iuc-badge iuc-badge-private">🔒</span>' : ''}</div><div class="iuc-fullname">\${user.fullName}</div></div></div>\`;
            }).join('');
            container.querySelectorAll('.iuc-user-avatar').forEach(img => {
                img.onerror = function() { this.src = this.dataset.default; this.onerror = null; };
            });
            container.querySelectorAll('.iuc-user-item').forEach(item => {
                const checkbox = item.querySelector('input[type="checkbox"]');
                const userId = item.dataset.userId;
                checkbox.onchange = (e) => {
                    const user = this.state.nonFollowers.find(u => u.id === userId);
                    if (e.target.checked) {
                        if (!this.state.selectedUsers.some(u => u.id === userId)) this.state.selectedUsers.push(user);
                        item.classList.add('selected');
                    } else {
                        this.state.selectedUsers = this.state.selectedUsers.filter(u => u.id !== userId);
                        item.classList.remove('selected');
                    }
                    this.updateSelectedCount();
                    this.updateSelectAllState();
                };
            });
        }

        updateSelectAllState() {
            const allSelected = this.state.nonFollowers.length > 0 && this.state.nonFollowers.every(u => this.state.selectedUsers.some(s => s.id === u.id));
            this.ui.selectAllCheckbox.checked = allSelected;
        }

        showNotification(message, type = 'info') {
            document.querySelectorAll('.iuc-notification').forEach(n => n.remove());
            const notification = document.createElement('div');
            notification.className = \`iuc-notification \${type}\`;
            notification.innerHTML = \`<span>\${type === 'success' ? '✅' : type === 'error' ? '❌' : '⚠️'}</span><span>\${message}</span>\`;
            document.body.appendChild(notification);
            setTimeout(() => {
                notification.style.animation = 'iuc-fadeIn 0.3s ease reverse';
                setTimeout(() => notification.remove(), 300);
            }, 4000);
        }

        close() {
            this.ui.container.style.animation = 'iuc-fadeIn 0.3s ease reverse';
            setTimeout(() => this.ui.container.remove(), 300);
        }

        sleep(ms) {
            return new Promise(resolve => setTimeout(resolve, ms));
        }
    }

    try {
        const checker = new InstagramUnfollowersChecker();
        await checker.init();
    } catch (error) {
        console.error('Fatal error:', error);
        alert('❌ Gagal menjalankan script: ' + error.message);
    }
})();`;

// Show preview in code block
document.addEventListener('DOMContentLoaded', () => {
    const codeContent = document.getElementById('codeContent');
    if (codeContent) {
        const preview = scriptCode.substring(0, 600) + '\n\n// ... (klik Copy Code untuk menyalin script lengkap)';
        codeContent.textContent = preview;
    }
});

// Copy button handler
const copyBtn = document.getElementById('copyBtn');
if (copyBtn) {
    copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(scriptCode)
            .then(() => {
                copyBtn.textContent = '✅ Copied!';
                copyBtn.classList.add('copied');

                setTimeout(() => {
                    copyBtn.textContent = 'Copy Code';
                    copyBtn.classList.remove('copied');
                }, 2000);
            })
            .catch(err => {
                console.error('Copy failed:', err);

                // Fallback: create textarea and copy
                const textarea = document.createElement('textarea');
                textarea.value = scriptCode;
                textarea.style.position = 'fixed';
                textarea.style.opacity = '0';
                document.body.appendChild(textarea);
                textarea.select();
                try {
                    document.execCommand('copy');
                    copyBtn.textContent = '✅ Copied!';
                    copyBtn.classList.add('copied');
                    setTimeout(() => {
                        copyBtn.textContent = 'Copy Code';
                        copyBtn.classList.remove('copied');
                    }, 2000);
                } catch (e) {
                    alert('❌ Gagal copy. Silakan copy manual.');
                }
                document.body.removeChild(textarea);
            });
    });
}
