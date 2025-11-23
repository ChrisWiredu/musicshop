// Noble King Enterprise System
(function() {
    'use strict';
    
    // State
    const state = {
        currentUser: null,
        currentRole: 'guest',
        products: [],
        sales: [], // Sales for the currently loaded date
        loginAttempts: {}, // Tracks failed login attempts
        transfers: [],
    };

    
    // Utilities
    const Utils = {
        simpleHash: (str) => {
            let hash = 0;
            for (let i = 0; i < str.length; i++) {
                hash = ((hash << 5) - hash) + str.charCodeAt(i);
                hash = hash & hash;
            }
            return hash.toString();
        }
    };
    
    // Authentication
    const Auth = {
        init() {
            this.loadSession();
            this.setupEventListeners();
            this.setupThemeToggle();
            this.setupProfilePictureUpload();
            // Keep body scrolling behavior healthy when modals open/close
            this._initModalOverflowSync();
        },
        
        loadSession() {
            // Check if user has a saved session
            const urlParams = new URLSearchParams(window.location.search);
            const inviteRole = urlParams.get('invite');

            try {
                const session = localStorage.getItem('noble_king_session');
                if (session) {
                    const sessionData = JSON.parse(session);
                    state.currentUser = sessionData;
                    state.currentRole = sessionData.role;
                    this.updateUI(); // User is logged in, normal flow
                } else {
                    // No session found, check for invite
                    this.updateUI();
                    if (inviteRole === 'attendant') {
                        // If it's an invitation link, go straight to register form
                        this.showRegistrationForInvite();
                    } else {
                        // Otherwise, show the standard login modal
                        this.showLoginModal();
                    }
                }
    } catch (e) {
                // No valid session found, show login modal
                this.updateUI();
                this.showLoginModal();
            }
        },
        
        updateUI() {
            const loginBtn = document.getElementById('login-btn');
            const userDropdown = document.getElementById('user-dropdown');
            const mainContent = document.getElementById('main-content');
            const footerContent = document.getElementById('footer-content');

            if (state.currentUser) {
                // User is logged in - show dropdown, hide login button
                if (loginBtn) loginBtn.style.display = 'none';
                if (userDropdown) {
                    userDropdown.style.display = 'inline-block';
                    this.updateUserDropdown();
                }
                if (mainContent) mainContent.hidden = false;
                if (footerContent) footerContent.hidden = false;
                
                // Update role-based visibility
                this.updateRoleVisibility();
                
                // Load profile picture for dropdown
                this.loadProfilePicture(state.currentUser.username);
            } else {
                // User is not logged in - show login button, hide dropdown
                if (loginBtn) loginBtn.style.display = 'inline-flex';
                if (userDropdown) userDropdown.style.display = 'none';
                if (mainContent) mainContent.hidden = true;
                if (footerContent) footerContent.hidden = true;
            }
        },
        
        updateUserDropdown() {
            const userName = document.getElementById('user-name');
            const userRole = document.getElementById('user-role');
            const dropdownUserName = document.getElementById('dropdown-user-name');
            const dropdownUserRole = document.getElementById('dropdown-user-role');
            const viewAttenданtsBtn = document.getElementById('view-attendants-btn');
            
            if (state.currentUser) {
                const displayRole = state.currentUser.role === 'manager' ? 'Administrator' : 'Shop Attendant';
                
                if (userName) userName.textContent = state.currentUser.username;
                if (userRole) userRole.textContent = displayRole;
                if (dropdownUserName) dropdownUserName.textContent = state.currentUser.username;
                if (dropdownUserRole) dropdownUserRole.textContent = displayRole;
                
                // Show "View Attendants" only for managers
                if (viewAttenданtsBtn) {
                    viewAttenданtsBtn.style.display = state.currentUser.role === 'manager' ? 'flex' : 'none';
                }
            }
        },
        
        updateRoleVisibility() {
            document.querySelectorAll('[data-roles]').forEach(section => {
                const allowedRoles = section.getAttribute('data-roles').split(',').map(r => r.trim());
                section.style.display = allowedRoles.includes(state.currentRole) ? '' : 'none';
            });
        },
        
        async login(email, password) {
            // Validate email format
            if (!email || !email.includes('@')) {
                return { success: false, error: 'Please enter a valid email address' };
            }

            // Get all registered users from localStorage
            const registeredUsers = JSON.parse(localStorage.getItem('noble_king_users') || '[]');
            
            // Default users (for demo)
            const defaultUsers = [
                { 
                    username: 'manager', 
                    email: 'manager@nobleking.com', 
                    password: '1234', 
                    role: 'manager',
                    firstName: 'John',
                    lastName: 'Manager',
                    isVerified: true
                },
                { 
                    username: 'assistant', 
                    email: 'assistant@nobleking.com', 
                    password: '1111', 
                    role: 'attendant',
                    firstName: 'Jane',
                    lastName: 'Assistant',
                    isVerified: true
                }
            ];
            
            // Combine default and registered users
            const allUsers = [...defaultUsers, ...registeredUsers];
            
            const user = allUsers.find(u => u.email === email);

            // Check if user exists
            if (!user) {
                state.loginAttempts[email] = (state.loginAttempts[email] || 0) + 1;
                
                if (state.loginAttempts[email] >= 3) {
                    delete state.loginAttempts[email];
                    ProductManager.showToast('Too many failed login attempts. Please recover your password.', 'error');
                    this.showForgotPasswordModal(email);
                    return { success: false, error: 'Too many failed attempts. Redirecting to password recovery.' };
                }
                
                return { success: false, error: 'Invalid email or password' };
            }


            // Handle login attempts for password
            if (user.password !== password) {
                state.loginAttempts[email] = (state.loginAttempts[email] || 0) + 1;
                
                if (state.loginAttempts[email] >= 3) {
                    // Reset attempts and trigger forgot password
                    delete state.loginAttempts[email];
                    ProductManager.showToast('Too many failed login attempts. Please recover your password.', 'error');
                    this.showForgotPasswordModal(email);
                    return { success: false, error: 'Too many failed attempts. Redirecting to password recovery.' };
                }
                
                return { success: false, error: `Invalid email or password. ${3 - state.loginAttempts[email]} attempts remaining.` };
            }

            // Reset login attempts on success
            delete state.loginAttempts[email];

            if (user && user.password === password) {
                state.currentUser = { 
                    username: user.username, 
                    role: user.role,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    email: user.email,
                    phone: user.phone || ''
                };
                state.currentRole = user.role;
                
                // Save session with login time
                const sessionData = {
                    ...state.currentUser,
                    loginTime: new Date().toISOString()
                };
                localStorage.setItem('noble_king_session', JSON.stringify(sessionData));
                
                this.updateUI();
                return { success: true, user: state.currentUser };
            } else {
                return { success: false, error: 'Invalid email or password' };
            }
        },

        register(fullName, email, username, password, role) {
            // Validate email format
            if (!email || !email.includes('@')) {
                return { success: false, error: 'Please enter a valid email address' };
            }

            // Validate password strength
            if (!this.validatePasswordStrength(password)) {
                return { success: false, error: 'Password must be at least 8 characters long and contain uppercase, lowercase, number, and special character' };
            }

            // Get existing users
            const existingUsers = JSON.parse(localStorage.getItem('noble_king_users') || '[]');
            
            // Check if username already exists
            const usernameExists = existingUsers.some(u => u.username === username) || 
                                  ['manager', 'assistant'].includes(username);
            if (usernameExists) {
                return { success: false, error: 'Username already exists' };
            }
            
            // Check if email already exists
            const emailExists = existingUsers.some(u => u.email === email);
            if (emailExists) {
                return { success: false, error: 'Email already registered' };
            }

            const nameParts = fullName.split(' ');
            const firstName = nameParts[0];
            const lastName = nameParts.slice(1).join(' ');

            // Add new user
            const newUser = { 
                username, 
                password, 
                role, 
                firstName,
                lastName,
                email,
                phone: '',
                created: new Date().toISOString(),
                isVerified: true,
                lastLogin: new Date().toISOString()
            };
            existingUsers.push(newUser);
            
            // Save to localStorage
            localStorage.setItem('noble_king_users', JSON.stringify(existingUsers));
            
            // Auto-login the user
            state.currentUser = newUser;
            state.currentRole = newUser.role;
            
            // Save session
            const sessionData = {
                username: newUser.username,
                email: newUser.email,
                role: newUser.role,
                loginTime: new Date().toISOString()
            };
            localStorage.setItem('noble_king_session', JSON.stringify(sessionData));
            
            // Update last login
            const userIndex = existingUsers.findIndex(u => u.username === username);
            if (userIndex !== -1) {
                existingUsers[userIndex].lastLogin = new Date().toISOString();
                localStorage.setItem('noble_king_users', JSON.stringify(existingUsers));
            }
            
            return { 
                success: true, 
                message: 'Account created successfully! You have been signed in.',
                user: newUser
            };
        },

        validatePasswordStrength(password) {
            // Password must be at least 8 characters and contain:
            // - At least one uppercase letter
            // - At least one lowercase letter  
            // - At least one number
            // - At least one special character
            const minLength = 8;
            const hasUpperCase = /[A-Z]/.test(password);
            const hasLowerCase = /[a-z]/.test(password);
            const hasNumbers = /\d/.test(password);
            const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);
            
            return password.length >= minLength && 
                   hasUpperCase && 
                   hasLowerCase && 
                   hasNumbers && 
                   hasSpecialChar;
        },

        generateUsernameSuggestions(fullName) {
            if (!fullName) return [];
            const nameParts = fullName.split(' ');
            const firstName = nameParts[0];
            const lastName = nameParts.slice(1).join(' ');

            if (!firstName || !lastName) return [];
            
            const first = firstName.toLowerCase().trim();
            const last = lastName.toLowerCase().trim();
            const suggestions = [];
            
            // Generate various combinations
            suggestions.push(`${first}${last}`);
            suggestions.push(`${first}.${last}`);
            suggestions.push(`${first}_${last}`);
            suggestions.push(`${first}${last}${Math.floor(Math.random() * 100)}`);
            suggestions.push(`${first}${last}${Math.floor(Math.random() * 1000)}`);
            suggestions.push(`${first.charAt(0)}${last}`);
            suggestions.push(`${first}${last.charAt(0)}`);
            suggestions.push(`${first.charAt(0)}${last.charAt(0)}${Math.floor(Math.random() * 100)}`);
            
            return [...new Set(suggestions)]; // Remove duplicates
        },
        
        checkUsernameAvailability(username) {
            const existingUsers = JSON.parse(localStorage.getItem('noble_king_users') || '[]');
            const defaultUsers = ['manager', 'assistant'];
            
            return !existingUsers.some(u => u.username === username) && 
                   !defaultUsers.includes(username);
        },
        
        forgotPassword(email) {
            if (!email || email.trim() === '') {
                return { success: false, error: 'Please enter your email address' };
            }

            // Validate email format
            if (!email.includes('@') || !email.endsWith('.com')) {
                return { success: false, error: 'Please enter a valid email address ending with .com' };
            }

            // Get all users (default + registered)
            const registeredUsers = JSON.parse(localStorage.getItem('noble_king_users') || '[]');
            const defaultUsers = [
                { 
                    username: 'manager', 
                    email: 'manager@nobleking.com', 
                    password: '1234', 
                    role: 'manager' 
                },
                { 
                    username: 'assistant', 
                    email: 'assistant@nobleking.com', 
                    password: '1111', 
                    role: 'attendant' 
                }
            ];
            const allUsers = [...defaultUsers, ...registeredUsers];
            
            const user = allUsers.find(u => u.email === email.trim());
            
            if (user) {
                // In a real app, you'd send an email. For demo, we'll show the password
                return { 
                    success: true, 
                    message: `Password recovery for "${email}": Your password is "${user.password}"`,
                    password: user.password 
                };
            } else {
                return { success: false, error: 'Email address not found' };
            }
        },
        
        logout() {
            state.currentUser = null;
            state.currentRole = 'guest';
            localStorage.removeItem('noble_king_session');
            this.updateUI();
            // Show login modal again after logout
            setTimeout(() => this.showLoginModal(), 100);
        },
        
        showLoginModal(focusFirst = true) {
            const modal = document.getElementById('auth-modal');
            if (modal) {
                modal.classList.add('active');
                modal.removeAttribute('hidden');
                document.body.style.overflow = 'hidden';
                
                if (focusFirst) {
                    // Focus first input
                    setTimeout(() => {
                        const firstInput = modal.querySelector('#login-email');
                        if (firstInput) firstInput.focus();
                    }, 200);
                }
            }
        },

        showForgotPasswordModal(prefilledEmail = '') {
            const email = prefilledEmail || prompt('Enter your email address to recover your password:');
            if (email) {
                const result = this.forgotPassword(email);
                if (result.success) {
                    ProductManager.showToast(result.message, 'success');
                    // Pre-fill the login form with the email
                    const loginEmail = document.getElementById('login-email');
                    if (loginEmail) {
                        loginEmail.value = prefilledEmail || email;
                        loginEmail.focus();
                    }
                } else {
                    ProductManager.showToast(result.error, 'error');
                }
            }
        },
        
        showRegistrationForInvite() {
            this.showLoginModal(false); // Open modal without focusing

            // Programmatically switch to the register tab
            const loginTab = document.getElementById('login-tab');
            const registerTab = document.getElementById('register-tab');
            const loginPanel = document.getElementById('login-panel');
            const registerPanel = document.getElementById('register-panel');
            
            if (loginTab && registerTab && loginPanel && registerPanel) {
                registerTab.classList.add('active');
                loginTab.classList.remove('active');
                registerPanel.hidden = false;
                loginPanel.hidden = true;
                registerTab.setAttribute('aria-selected', 'true');
                loginTab.setAttribute('aria-selected', 'false');
            }

            // Pre-select and disable the role dropdown
            const roleSelect = document.getElementById('register-role');
            if (roleSelect) {
                roleSelect.value = 'attendant';
                roleSelect.disabled = true;
            }

            // Focus the first name input
            setTimeout(() => {
                const firstNameInput = document.getElementById('register-first-name');
                if (firstNameInput) {
                    firstNameInput.focus();
                }
            }, 200);

            ProductManager.showToast('Welcome! Please register as a Shop Attendant.', 'info');
        },

        setupEventListeners() {
            const loginBtn = document.getElementById('login-btn');
            const logoutBtn = document.getElementById('logout-btn');
            const loginForm = document.getElementById('login-form');
            const userDropdownTrigger = document.getElementById('user-dropdown-trigger');
            const viewAttenданtsBtn = document.getElementById('view-attendants-btn');
            
            if (loginBtn) {
                loginBtn.addEventListener('click', () => {
                    this.showLoginModal();
                });
            }
            
            if (logoutBtn) {
                logoutBtn.addEventListener('click', () => {
                    this.logout();
                });
            }
            
            // User dropdown functionality
            if (userDropdownTrigger) {
                userDropdownTrigger.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.toggleUserDropdown();
                });
            }
            
            // View attendants functionality
            if (viewAttenданtsBtn) {
                viewAttenданtsBtn.addEventListener('click', () => {
                    this.showAttenданtsModal();
                });
            }
            
            // View profile functionality
            const viewProfileBtn = document.getElementById('view-profile-btn');
            if (viewProfileBtn) {
                viewProfileBtn.addEventListener('click', () => {
                    this.showProfileModal();
                });
            }
            
            // Close dropdown when clicking outside
            document.addEventListener('click', (e) => {
                const dropdown = document.getElementById('user-dropdown');
                if (dropdown && !dropdown.contains(e.target)) {
                    this.closeUserDropdown();
                }
            });
            
            if (loginForm) {
                loginForm.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    
                    const emailEl = document.getElementById('login-email');
                    const email = emailEl.value.trim();
                    const password = document.getElementById('login-password').value;
                    
                    if (!email || !password) {
                        ProductManager.showToast('Please fill in all fields', 'error');
                        return;
                    }
                    
                    const result = await this.login(email, password);
                    
                    if (result.success) {
                        // Close modal
                        const modal = document.getElementById('auth-modal');
                        if (modal) {
                            modal.classList.remove('active');
                            document.body.style.overflow = '';
                            setTimeout(() => modal.setAttribute('hidden', ''), 300);
                        }
                        
                        // Clear form
                        loginForm.reset();
                        
                        ProductManager.showToast(`Welcome, ${result.user.firstName} ${result.user.lastName}!`, 'success');
                    } else {
                        ProductManager.showToast(result.error, 'error');
                    }
                });
            }


            // Setup register form
            const registerForm = document.getElementById('register-form');
            if (registerForm) {
                registerForm.addEventListener('submit', (e) => {
                    e.preventDefault();
                    
                    const fullName = document.getElementById('register-full-name').value.trim();
                    const emailEl = document.getElementById('register-email');
                    const email = emailEl?.value.trim();
                    const password = document.getElementById('register-password').value;
                    const confirmPassword = document.getElementById('register-confirm-password').value;
                    const role = document.getElementById('register-role').value;
                    
                    if (!fullName || !password || !confirmPassword || !email || !role) {
                        ProductManager.showToast('Please fill in all fields.', 'error');
                        return;
                    }
                    
                    // Generate username from email (part before @) or full name
                    let username = email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
                    if (!username || username.length < 3) {
                        // Fallback to full name if email part is too short
                        username = fullName.toLowerCase().replace(/[^a-z0-9]/g, '').substring(0, 20);
                    }
                    
                    // Ensure username is unique by appending numbers if needed
                    const existingUsers = JSON.parse(localStorage.getItem('noble_king_users') || '[]');
                    let finalUsername = username;
                    let counter = 1;
                    while (existingUsers.some(u => u.username === finalUsername) || ['manager', 'assistant'].includes(finalUsername)) {
                        finalUsername = username + counter;
                        counter++;
                    }
                    username = finalUsername;
                    
                    if (password !== confirmPassword) {
                        ProductManager.showToast('Passwords do not match.', 'error');
                        return;
                    }
                    
                    // Register the user (auto-login is handled in register function)
                    const result = this.register(fullName, email, username, password, role || 'attendant');
                    
                    if (result.success) {
                        ProductManager.showToast(result.message, 'success');
                        
                        // Close modal
                        const modal = document.getElementById('auth-modal');
                        if (modal) {
                            modal.classList.remove('active');
                            document.body.style.overflow = '';
                            setTimeout(() => modal.setAttribute('hidden', ''), 300);
                        }
                        
                        // Clear register form
                        registerForm.reset();
                        
                        // Hide verification fields (if they exist)
                        const verificationGroup = document.getElementById('register-verification-group');
                        if (verificationGroup) verificationGroup.style.display = 'none';
                        
                        // Update UI to show logged in state
                        this.updateUI();
                        this.updateUserDropdown();
                        
                        // Show welcome message
                        if (result.user) {
                            ProductManager.showToast(`Welcome, ${result.user.firstName} ${result.user.lastName}!`, 'success');
                        }
                    } else {
                        ProductManager.showToast(result.error, 'error');
                    }
                });
            }


            // Setup auth tabs
            const loginTab = document.getElementById('login-tab');
            const registerTab = document.getElementById('register-tab');
            const loginPanel = document.getElementById('login-panel');
            const registerPanel = document.getElementById('register-panel');
            const socialLoginButtons = document.querySelectorAll('.social-login-btn');

            const socialLoginHandler = () => {
                ProductManager.showToast('Social login is a demo feature and requires a backend.', 'info');
            };

            socialLoginButtons.forEach(button => button.addEventListener('click', socialLoginHandler));
            
            if (loginTab && registerTab && loginPanel && registerPanel) {
                loginTab.addEventListener('click', () => {
                    loginTab.classList.add('active');
                    registerTab.classList.remove('active');
                    loginPanel.hidden = false;
                    registerPanel.hidden = true;
                    loginTab.setAttribute('aria-selected', 'true');
                    registerTab.setAttribute('aria-selected', 'false');
                });
                
                registerTab.addEventListener('click', () => {
                    registerTab.classList.add('active');
                    loginTab.classList.remove('active');
                    registerPanel.hidden = false;
                    loginPanel.hidden = true;
                    registerTab.setAttribute('aria-selected', 'true');
                    loginTab.setAttribute('aria-selected', 'false');
                });
                
                // Handle "Create Account" link in login form
                const switchToRegister = document.getElementById('switch-to-register');
                if (switchToRegister) {
                    switchToRegister.addEventListener('click', () => {
                        registerTab.classList.add('active');
                        loginTab.classList.remove('active');
                        registerPanel.hidden = false;
                        loginPanel.hidden = true;
                        registerTab.setAttribute('aria-selected', 'true');
                        loginTab.setAttribute('aria-selected', 'false');
                    });
                }
            }
            
            // Setup forgot password link
            const forgotPasswordLink = document.getElementById('forgot-password-link');
            if (forgotPasswordLink) {
                forgotPasswordLink.addEventListener('click', (e) => {
                    e.preventDefault();
                    this.showForgotPasswordModal();
                });
            }
            
            // Setup password toggles
            this.setupPasswordToggles();
            
            // Setup username suggestions
            this.setupUsernameSuggestions();
            
            // Close modal when clicking backdrop
            const modal = document.getElementById('auth-modal');
            if (modal) {
                const backdrop = modal.querySelector('.modal-backdrop');
                if (backdrop) {
                    backdrop.addEventListener('click', () => {
                        modal.classList.remove('active');
                        document.body.style.overflow = '';
                        setTimeout(() => modal.setAttribute('hidden', ''), 300);
                    });
                }
            }
        },

        // ===== Forgot Password (Front-end Mock) =====
        openForgotPasswordModal() {
            const modal = document.getElementById('forgot-password-modal');
            if (!modal) return;
            modal.classList.add('active');
            modal.removeAttribute('hidden');
            document.body.style.overflow = 'hidden';

            const closeBtn = document.getElementById('forgot-modal-close');
            if (closeBtn) closeBtn.onclick = () => this.closeForgotPasswordModal();

            const sendBtn = document.getElementById('fp-send-code-btn');
            const verifyBtn = document.getElementById('fp-verify-reset-btn');

            if (sendBtn && !sendBtn._bound) {
                sendBtn._bound = true;
                sendBtn.addEventListener('click', () => this.fpSendCode());
            }
            if (verifyBtn && !verifyBtn._bound) {
                verifyBtn._bound = true;
                verifyBtn.addEventListener('click', () => this.fpVerifyAndReset());
            }
        },

        closeForgotPasswordModal() {
            const modal = document.getElementById('forgot-password-modal');
            if (!modal) return;
            modal.classList.remove('active');
            document.body.style.overflow = '';
            setTimeout(() => modal.setAttribute('hidden', ''), 300);
            // Reset fields
            const form = document.getElementById('forgot-password-form');
            if (form) form.reset();
            const codeSection = document.getElementById('fp-code-section');
            if (codeSection) codeSection.style.display = 'none';
            delete state._fp;
        },

        fpSendCode() {
            let identifier = document.getElementById('fp-identifier')?.value.trim();
            if (!identifier) { ProductManager.showToast('Enter email or phone', 'error'); return; }
            // Simulate user lookup
            const users = JSON.parse(localStorage.getItem('noble_king_users') || '[]');
            const defaultUsers = [{username:'manager',email:'manager@nobleking.com',phone:'+233123456789',password:'1234'},{username:'assistant',email:'assistant@nobleking.com',phone:'+233987654321',password:'1111'}];
            const allUsers = [...defaultUsers, ...users];
            const user = allUsers.find(u => u.email === identifier || u.phone === identifier);
            if (!user) { ProductManager.showToast('Account not found', 'error'); return; }
            // Generate 6-digit code
            const code = Math.floor(100000 + Math.random() * 900000).toString();
            state._fp = { identifier, username: user.username, code, expiresAt: Date.now() + 5 * 60 * 1000 };
            const codeSection = document.getElementById('fp-code-section');
            if (codeSection) codeSection.style.display = '';
            const destText = document.getElementById('fp-destination-text');
            if (destText) destText.textContent = identifier.includes('@') ? `A verification code has been sent to ${identifier}` : `A verification code has been sent via SMS to ${identifier}`;
            // Demo only: show the code so user can continue without backend
            const demo = document.getElementById('fp-demo-code');
            if (demo) { demo.hidden = false; demo.textContent = `Demo code (for testing): ${code}`; }
            // Resend cooldown
            const resend = document.getElementById('fp-resend-link');
            if (resend) {
                let remaining = 30;
                resend.hidden = false;
                resend.disabled = true;
                resend.textContent = `Resend in ${remaining}s`;
                const interval = setInterval(() => {
                    remaining -= 1;
                    resend.textContent = remaining > 0 ? `Resend in ${remaining}s` : 'Resend code';
                    if (remaining <= 0) {
                        clearInterval(interval);
                        resend.disabled = false;
                    }
                }, 1000);
                if (!resend._bound) {
                    resend._bound = true;
                    resend.addEventListener('click', () => this.fpSendCode());
                }
            }
        },

        fpVerifyAndReset() {
            const codeInput = document.getElementById('fp-code')?.value.trim();
            const newPass = document.getElementById('fp-new-password')?.value;
            if (!state._fp) { ProductManager.showToast('Send a code first', 'error'); return; }
            if (!codeInput || !newPass) { ProductManager.showToast('Enter code and new password', 'error'); return; }
            if (Date.now() > state._fp.expiresAt) { ProductManager.showToast('Code expired', 'error'); return; }
            if (codeInput !== state._fp.code) { ProductManager.showToast('Invalid code', 'error'); return; }

            // Update password in local storage users
            const users = JSON.parse(localStorage.getItem('noble_king_users') || '[]');
            const idx = users.findIndex(u => u.username === state._fp.username || u.email === state._fp.identifier || u.phone === state._fp.identifier);
            if (idx >= 0) {
                users[idx].password = newPass;
                localStorage.setItem('noble_king_users', JSON.stringify(users));
                ProductManager.showToast('Password reset successfully', 'success');
                this.closeForgotPasswordModal();
                return;
            }
            // Default users cannot be changed in demo
            ProductManager.showToast('Password reset not allowed for system accounts', 'warning');
        },
        
        showAuthError(message) {
            const errorDiv = document.getElementById('auth-error');
            if (errorDiv) {
                errorDiv.textContent = message;
                errorDiv.hidden = false;
                errorDiv.setAttribute('aria-live', 'assertive');
            }
        },

        setupThemeToggle() {
            const toggleBtn = document.getElementById('theme-toggle-btn');
            if (!toggleBtn) return;

            const sunIcon = toggleBtn.querySelector('.sun-icon');
            const moonIcon = toggleBtn.querySelector('.moon-icon');

            const applyTheme = (theme) => {
                if (theme === 'light') {
                    document.body.classList.add('light-mode');
                    if (sunIcon) sunIcon.style.display = 'none';
                    if (moonIcon) moonIcon.style.display = 'block';
                    toggleBtn.setAttribute('aria-label', 'Switch to dark theme');
                } else {
                    document.body.classList.remove('light-mode');
                    if (sunIcon) sunIcon.style.display = 'block';
                    if (moonIcon) moonIcon.style.display = 'none';
                    toggleBtn.setAttribute('aria-label', 'Switch to light theme');
                }
            };

            // Check for saved theme in localStorage
            const savedTheme = localStorage.getItem('noble_king_theme');
            if (savedTheme) {
                applyTheme(savedTheme);
            } else {
                // Default to dark theme
                applyTheme('dark');
            }

            toggleBtn.addEventListener('click', (e) => {
                e.stopPropagation(); // Prevent dropdown from closing
                const isLightMode = document.body.classList.contains('light-mode');
                
                if (isLightMode) {
                    // Switch to dark mode
                    applyTheme('dark');
                    localStorage.setItem('noble_king_theme', 'dark');
                } else {
                    // Switch to light mode
                    applyTheme('light');
                    localStorage.setItem('noble_king_theme', 'light');
                }

                // Update charts if they exist
                if (window.DashboardManager) {
                    DashboardManager.updateChartThemes();
                }
            });
        },

        setupPasswordToggles() {
            const toggles = document.querySelectorAll('.password-toggle');
            toggles.forEach(toggle => {
                toggle.addEventListener('click', (e) => {
                    e.preventDefault(); 
                    const inputGroup = toggle.closest('.auth-input-group');
                    const input = inputGroup.querySelector('input');
                    const eyeOpen = toggle.querySelector('.eye-open');
                    const eyeClosed = toggle.querySelector('.eye-closed');
                    
                    if (input && eyeOpen && eyeClosed) {
                        if (input.type === 'password') {
                            input.type = 'text';
                            toggle.setAttribute('aria-label', 'Hide password');
                        } else {
                            input.type = 'password';
                            toggle.setAttribute('aria-label', 'Show password');
                        }
                    }
                });
            });
        },
        
        setupUsernameSuggestions() {
            const firstNameInput = document.getElementById('register-first-name');
            const lastNameInput = document.getElementById('register-last-name');
            const usernameInput = document.getElementById('register-username');
            const suggestionsContainer = document.getElementById('username-suggestions');
            const suggestionList = document.getElementById('suggestion-list');
            
            if (!firstNameInput || !lastNameInput || !usernameInput || !suggestionsContainer || !suggestionList) return;
            
            let suggestions = [];
            let selectedIndex = -1;
            
            // Generate suggestions when first/last name changes
            const generateSuggestions = () => {
                const firstName = firstNameInput.value.trim();
                const lastName = lastNameInput.value.trim();
                
                if (firstName && lastName) {
                    suggestions = this.generateUsernameSuggestions(firstName, lastName);
                    this.displayUsernameSuggestions(suggestions, suggestionList);
                    suggestionsContainer.style.display = 'block';
                } else {
                    suggestionsContainer.style.display = 'none';
                }
            };
            
            firstNameInput.addEventListener('input', generateSuggestions);
            lastNameInput.addEventListener('input', generateSuggestions);
            
            // Handle username input changes
            usernameInput.addEventListener('input', (e) => {
                const username = e.target.value.trim();
                if (username) {
                    const isAvailable = this.checkUsernameAvailability(username);
                    this.updateUsernameAvailability(username, isAvailable);
                }
                suggestionsContainer.style.display = 'none';
            });
            
            // Handle suggestion clicks
            suggestionList.addEventListener('click', (e) => {
                const suggestionItem = e.target.closest('.username-suggestion-item');
                if (suggestionItem) {
                    const username = suggestionItem.dataset.username;
                    usernameInput.value = username;
                    suggestionsContainer.style.display = 'none';
                    usernameInput.focus();
                }
            });
            
            // Handle keyboard navigation
            usernameInput.addEventListener('keydown', (e) => {
                if (suggestionsContainer.style.display === 'none') return;
                
                const items = suggestionList.querySelectorAll('.username-suggestion-item');
                
                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    selectedIndex = Math.min(selectedIndex + 1, items.length - 1);
                    this.updateSuggestionSelection(items, selectedIndex);
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    selectedIndex = Math.max(selectedIndex - 1, -1);
                    this.updateSuggestionSelection(items, selectedIndex);
                } else if (e.key === 'Enter' && selectedIndex >= 0) {
                    e.preventDefault();
                    const selectedItem = items[selectedIndex];
                    if (selectedItem) {
                        const username = selectedItem.dataset.username;
                        usernameInput.value = username;
                        suggestionsContainer.style.display = 'none';
                    }
                } else if (e.key === 'Escape') {
                    suggestionsContainer.style.display = 'none';
                    selectedIndex = -1;
                }
            });
            
            // Close suggestions when clicking outside
            document.addEventListener('click', (e) => {
                if (!usernameInput.contains(e.target) && !suggestionsContainer.contains(e.target)) {
                    suggestionsContainer.style.display = 'none';
                }
            });
        },
        
        displayUsernameSuggestions(suggestions, container) {
            container.innerHTML = suggestions.map((suggestion, index) => {
                const isAvailable = this.checkUsernameAvailability(suggestion);
                return `
                    <div class="username-suggestion-item" data-username="${suggestion}">
                        <span class="username-suggestion-text">${suggestion}</span>
                        <span class="username-availability ${isAvailable ? 'username-available' : 'username-taken'}">
                            ${isAvailable ? 'Available' : 'Taken'}
                        </span>
                    </div>
                `;
            }).join('');
        },
        
        updateSuggestionSelection(items, index) {
            items.forEach((item, i) => {
                if (i === index) {
                    item.classList.add('selected');
                } else {
                    item.classList.remove('selected');
                }
            });
        },
        
        updateUsernameAvailability(username, isAvailable) {
            // This could be used to show real-time availability feedback
            // For now, we'll just update the suggestions if they're visible
        },
        
        toggleUserDropdown() {
            const trigger = document.getElementById('user-dropdown-trigger');
            const menu = document.getElementById('user-dropdown-menu');
            
            if (trigger && menu) {
                const isOpen = trigger.getAttribute('aria-expanded') === 'true';
                
                if (isOpen) {
                    this.closeUserDropdown();
                } else {
                    this.openUserDropdown();
                }
            }
        },
        
        openUserDropdown() {
            const trigger = document.getElementById('user-dropdown-trigger');
            const menu = document.getElementById('user-dropdown-menu');
            
            if (trigger && menu) {
                trigger.setAttribute('aria-expanded', 'true');
                menu.classList.add('show');
            }
        },
        
        closeUserDropdown() {
            const trigger = document.getElementById('user-dropdown-trigger');
            const menu = document.getElementById('user-dropdown-menu');
            
            if (trigger && menu) {
                trigger.setAttribute('aria-expanded', 'false');
                menu.classList.remove('show');
            }
        },
        
        showAttenданtsModal() {
            const modal = document.getElementById('attendants-modal');
            if (modal) {
                this.loadAttendants();
                modal.classList.add('active');
                modal.removeAttribute('hidden');
                document.body.style.overflow = 'hidden';
            }
        },
        
        loadAttendants() {
            const attendantsList = document.getElementById('attendants-list');
            const emptyState = document.getElementById('attendants-empty-state');
            if (!attendantsList) return;
            
            // Get registered users with 'attendant' role
            const registeredUsers = JSON.parse(localStorage.getItem('noble_king_users') || '[]');
            const attendants = registeredUsers.filter(user => user.role === 'attendant');
            
            // Update stats
            this.updateAttendantsStats(attendants);
            
            if (attendants.length === 0) {
                attendantsList.innerHTML = '';
                if (emptyState) {
                    emptyState.style.display = 'flex';
                }
                return;
            }
            
            if (emptyState) {
                emptyState.style.display = 'none';
            }
            
            const attendantsHTML = attendants.map(attendant => {
                const initials = attendant.username.substring(0, 2).toUpperCase();
                const createdDate = attendant.created ? 
                    new Date(attendant.created).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric'
                    }) : 'Unknown';
                
                // Check for profile picture
                const profilePicture = localStorage.getItem(`noble_king_profile_${attendant.username}`);
                const avatarContent = profilePicture ? 
                    `<img src="${profilePicture}" alt="${attendant.username}" class="attendant-avatar-img">` :
                    initials;
                
                return `
                    <div class="attendant-card">
                        <div class="attendant-avatar">${avatarContent}</div>
                        <div class="attendant-info">
                            <div class="attendant-name">${attendant.username}</div>
                            <div class="attendant-role">Shop Attendant</div>
                            <div class="attendant-created">Joined: ${createdDate}</div>
                        </div>
                        <div class="attendant-actions">
                            <button class="btn btn-sm attendant-delete-btn" onclick="Auth.deleteAttendantAccount('${attendant.username}')" title="Delete attendant account">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M3 6H5H21" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                    <path d="M8 6V4C8 3.46957 8.21071 2.96086 8.58579 2.58579C8.96086 2.21071 9.46957 2 10 2H14C14.5304 2 15.0391 2.21071 15.4142 2.58579C15.7893 2.96086 16 3.46957 16 4V6M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6H19Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                </svg>
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
            
            attendantsList.innerHTML = attendantsHTML;
        },

        generateInviteLink() {
            const baseUrl = window.location.href.split('?')[0];
            const inviteUrl = `${baseUrl}?invite=attendant`;
            // Open auth modal to register/sign in as attendant
            this.showRegistrationForInvite();
            // Also copy link for sharing
            if (navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(inviteUrl).then(() => {
                    ProductManager.showToast('Invite link copied. Share it with the attendant.', 'success');
                }).catch(() => {});
            }
            // Close the attendants modal
            const modal = document.getElementById('attendants-modal');
            if (modal) modal.classList.remove('active');
        },

        deleteAttendantAccount(username) {
            if (confirm(`Are you sure you want to delete the account for "${username}"? This action cannot be undone.`)) {
                let registeredUsers = JSON.parse(localStorage.getItem('noble_king_users') || '[]');
                const initialLength = registeredUsers.length;
                
                registeredUsers = registeredUsers.filter(u => u.username !== username);

                if (registeredUsers.length < initialLength) {
                    localStorage.setItem('noble_king_users', JSON.stringify(registeredUsers));
                    // Also remove their profile picture if it exists
                    localStorage.removeItem(`noble_king_profile_${username}`);
                    
                    ProductManager.showToast(`Account "${username}" has been deleted.`, 'success');
                    this.loadAttendants(); // Refresh the list
                } else {
                    ProductManager.showToast(`Could not find account "${username}".`, 'error');
                }
            }
        },
        
        updateAttendantsStats(attendants) {
            // Update total attendants count
            const totalAttenданtsEl = document.getElementById('total-attendants');
            if (totalAttenданtsEl) {
                totalAttenданtsEl.textContent = attendants.length;
            }
            
            // Calculate attendants created this month
            const thisMonth = new Date();
            thisMonth.setDate(1);
            thisMonth.setHours(0, 0, 0, 0);
            
            const recentAttendants = attendants.filter(attendant => {
                if (!attendant.created) return false;
                const createdDate = new Date(attendant.created);
                return createdDate >= thisMonth;
            });
            
            const recentAttenданtsEl = document.getElementById('recent-attendants');
            if (recentAttenданtsEl) {
                recentAttenданtsEl.textContent = recentAttendants.length;
            }
        },
        
        loadProfilePicture(username) {
            const profilePicture = localStorage.getItem(`noble_king_profile_${username}`);
            const avatarImg = document.getElementById('profile-avatar-img');
            const avatarIcon = document.getElementById('profile-avatar-icon');
            const dropdownImg = document.getElementById('user-avatar-dropdown-img');
            const dropdownIcon = document.getElementById('user-avatar-dropdown-icon');
            
            if (profilePicture) {
                // Show profile picture in modal
                if (avatarImg && avatarIcon) {
                    avatarImg.src = profilePicture;
                    avatarImg.style.display = 'block';
                    avatarIcon.style.display = 'none';
                }
                
                // Show profile picture in dropdown
                if (dropdownImg && dropdownIcon) {
                    dropdownImg.src = profilePicture;
                    dropdownImg.style.display = 'block';
                    dropdownIcon.style.display = 'none';
                }
            } else {
                // Show default icon in modal
                if (avatarImg && avatarIcon) {
                    avatarImg.style.display = 'none';
                    avatarIcon.style.display = 'block';
                }
                
                // Show default icon in dropdown
                if (dropdownImg && dropdownIcon) {
                    dropdownImg.style.display = 'none';
                    dropdownIcon.style.display = 'block';
                }
            }
        },
        
        setupProfilePictureUpload() {
            const uploadBtn = document.getElementById('profile-avatar-upload');
            const fileInput = document.getElementById('profile-picture-input');
            
            if (uploadBtn && fileInput) {
                uploadBtn.addEventListener('click', () => {
                    fileInput.click();
                });
                
                fileInput.addEventListener('change', (e) => {
                    const file = e.target.files[0];
                    if (file) {
                        this.handleProfilePictureUpload(file);
                    }
                });
            }
        },
        
        handleProfilePictureUpload(file) {
            // Validate file type
            if (!file.type.startsWith('image/')) {
                ProductManager.showToast('Please select a valid image file!', 'error');
                return;
            }
            
            // Validate file size (max 2MB)
            if (file.size > 2 * 1024 * 1024) {
                ProductManager.showToast('Image size must be less than 2MB!', 'error');
                return;
            }
            
            const reader = new FileReader();
            reader.onload = (e) => {
                const imageData = e.target.result;
                
                // Create an image to validate dimensions and compress if needed
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    
                    // Set canvas size (max 400x400 for storage efficiency)
                    const maxSize = 400;
                    let { width, height } = img;
                    
                    if (width > height) {
                        if (width > maxSize) {
                            height = (height * maxSize) / width;
                            width = maxSize;
                        }
                    } else {
                        if (height > maxSize) {
                            width = (width * maxSize) / height;
                            height = maxSize;
                        }
                    }
                    
                    canvas.width = width;
                    canvas.height = height;
                    
                    // Draw and compress the image
                    ctx.drawImage(img, 0, 0, width, height);
                    const compressedImageData = canvas.toDataURL('image/jpeg', 0.8);
                    
                    // Save to localStorage
                    try {
                        localStorage.setItem(`noble_king_profile_${state.currentUser.username}`, compressedImageData);
                        
                        // Update UI
                        this.loadProfilePicture(state.currentUser.username);
                        ProductManager.showToast('Profile picture updated successfully!', 'success');
                    } catch (error) {
                        ProductManager.showToast('Failed to save profile picture. Image may be too large.', 'error');
                    }
                };
                img.src = imageData;
            };
            reader.readAsDataURL(file);
        },
        
        showProfileModal() {
            const modal = document.getElementById('profile-modal');
            if (modal && state.currentUser) {
                this.loadUserProfile();
                modal.classList.add('active');
                modal.removeAttribute('hidden');
                document.body.style.overflow = 'hidden';
                
                // Close user dropdown
                this.closeUserDropdown();
            }
        },

        // Keep body scrolling in sync with modal visibility.
        // Some modal open/close paths set document.body.style.overflow directly and
        // a missed path can leave it 'hidden'. Use a MutationObserver to ensure
        // the page is scrollable whenever no modal has the 'active' class.
        _initModalOverflowSync() {
            const update = () => {
                const anyActive = !!document.querySelector('.modal.active');
                document.body.style.overflow = anyActive ? 'hidden' : '';
            };

            // Initial sync
            update();

            // Observe class changes on existing modals
            const modalObserver = new MutationObserver((mutations) => {
                let changed = false;
                for (const m of mutations) {
                    if (m.type === 'attributes' && m.attributeName === 'class') {
                        const t = m.target;
                        if (t && t.classList && t.classList.contains('modal')) changed = true;
                    }
                }
                if (changed) update();
            });

            document.querySelectorAll('.modal').forEach(modal => {
                modalObserver.observe(modal, { attributes: true, attributeFilter: ['class'] });
            });

            // Observe additions/removals of modal elements
            const domObserver = new MutationObserver((mutations) => {
                let needsUpdate = false;
                for (const m of mutations) {
                    if (m.type === 'childList') {
                        m.addedNodes.forEach(n => {
                            if (n.nodeType === 1 && n.classList && n.classList.contains('modal')) {
                                modalObserver.observe(n, { attributes: true, attributeFilter: ['class'] });
                                needsUpdate = true;
                            }
                        });
                        m.removedNodes.forEach(n => { if (n.nodeType === 1 && n.classList && n.classList.contains('modal')) needsUpdate = true; });
                    }
                }
                if (needsUpdate) update();
            });

                domObserver.observe(document.body, { childList: true, subtree: true });
            },
        
        loadUserProfile() {
            if (!state.currentUser) return;
            
            const user = state.currentUser;
            const displayRole = user.role === 'manager' ? 'Administrator' : 'Shop Attendant';
            
            // Update profile information
            const fullName = user.firstName && user.lastName 
                ? `${user.firstName} ${user.lastName}`
                : user.username;
            document.getElementById('profile-name').textContent = fullName;
            document.getElementById('profile-role').textContent = displayRole;
            document.getElementById('profile-username').textContent = user.username;
            document.getElementById('profile-user-role').textContent = displayRole;
            
            // Update contact information
            const profileEmail = document.getElementById('profile-email');
            const profilePhone = document.getElementById('profile-phone');
            if (profileEmail) profileEmail.textContent = user.email || 'No email provided';
            if (profilePhone) profilePhone.textContent = user.phone || 'No phone provided';
            
            // Load and display profile picture
            this.loadProfilePicture(user.username);
            
            // Check if this is a default account or registered account
            const registeredUsers = JSON.parse(localStorage.getItem('noble_king_users') || '[]');
            const isRegisteredUser = registeredUsers.find(u => u.username === user.username);
            const isDefaultAccount = ['manager', 'assistant'].includes(user.username);
            
            // Update account badges
            const accountBadge = document.getElementById('profile-account-badge');
            if (accountBadge) {
                accountBadge.textContent = isDefaultAccount ? 'System Account' : 'Registered Account';
            }
            
            if (isRegisteredUser) {
                document.getElementById('profile-account-type').textContent = 'Registered Account';
                const createdDate = isRegisteredUser.created ? 
                    new Date(isRegisteredUser.created).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                    }) : 'Unknown';
                document.getElementById('profile-created').textContent = createdDate;
                
                // Show delete account button for registered users
                const deleteBtn = document.getElementById('delete-account-btn');
                if (deleteBtn) deleteBtn.style.display = 'inline-flex';
            } else if (isDefaultAccount) {
                document.getElementById('profile-account-type').textContent = 'System Default Account';
                document.getElementById('profile-created').textContent = 'System Default';
                
                // Hide delete account button for default accounts
                const deleteBtn = document.getElementById('delete-account-btn');
                if (deleteBtn) deleteBtn.style.display = 'none';
            }
            
            // Update session information
            const session = JSON.parse(localStorage.getItem('noble_king_session') || '{}');
            const loginTime = session.loginTime ? 
                new Date(session.loginTime).toLocaleString() : 
                'Current session';
            document.getElementById('profile-login-time').textContent = loginTime;
            
            // Calculate and update session duration
            if (session.loginTime) {
                const sessionStart = new Date(session.loginTime);
                const now = new Date();
                const duration = Math.floor((now - sessionStart) / 1000 / 60); // minutes
                
                let durationText;
                if (duration < 1) {
                    durationText = 'Just now';
                } else if (duration < 60) {
                    durationText = `${duration} minute${duration !== 1 ? 's' : ''}`;
                } else {
                    const hours = Math.floor(duration / 60);
                    const mins = duration % 60;
                    durationText = `${hours}h ${mins}m`;
                }
                const sessionDurationEl = document.getElementById('profile-session-duration');
                if (sessionDurationEl) {
                    sessionDurationEl.textContent = durationText;
                }
            } else {
                const sessionDurationEl = document.getElementById('profile-session-duration');
                if (sessionDurationEl) {
                    sessionDurationEl.textContent = '--';
                }
            }
            
            document.getElementById('profile-last-activity').textContent = 'Active now';
            
            // Show stats for managers
            const statsSection = document.getElementById('profile-stats');
            if (user.role === 'manager' && statsSection) {
                statsSection.style.display = 'grid';
                
                // Update product count
                const totalProductsEl = document.getElementById('total-products');
                if (totalProductsEl) {
                    totalProductsEl.textContent = state.products.length;
                }
                
                // Get today's sales and transfers
                const today = new Date().toISOString().split('T')[0];
                const todaySales = JSON.parse(localStorage.getItem(`noble_king_sales_${today}`) || '[]');
                const todayTransfers = JSON.parse(localStorage.getItem(`noble_king_transfers_${today}`) || '[]');
                
                const todaySalesEl = document.getElementById('today-sales');
                const todayTransfersEl = document.getElementById('today-transfers');
                
                if (todaySalesEl) todaySalesEl.textContent = todaySales.length;
                if (todayTransfersEl) todayTransfersEl.textContent = todayTransfers.length;
            } else if (statsSection) {
                statsSection.style.display = 'none';
            }
            
            // Update avatar based on role
            const avatar = document.getElementById('profile-avatar');
            if (avatar) {
                if (user.role === 'manager') {
                    avatar.style.background = 'linear-gradient(135deg, var(--primary-100), var(--primary-200))';
                    avatar.style.borderColor = 'var(--primary-300)';
                } else {
                    avatar.style.background = 'linear-gradient(135deg, var(--success-100), var(--success-200))';
                    avatar.style.borderColor = 'var(--success-300)';
                }
            }
        }
    };
    
    // Product Management
    const ProductManager = {

        // --- Group dropdown helper: keep datalist updated and perform case-insensitive matching ---
        updateGroupDropdown() {
            const listEl = document.getElementById('product-group-list');
            if (!listEl) return;
            // Collect unique groups (preserve display casing of first occurrence)
            const groups = {};
            state.products.forEach(p => {
                if (p.group) {
                    const key = p.group.trim().toLowerCase();
                    if (key) groups[key] = groups[key] || p.group.trim();
                }
            });
            const options = Object.values(groups).sort((a,b) => a.toLowerCase().localeCompare(b.toLowerCase()));
            listEl.innerHTML = options.map(g => `<option value="${g}">`).join('');
        },

        // Normalize a group name: if it exists (case-insensitive) return existing display version, else return a capitalized version
        normalizeGroupName(input) {
            if (!input) return 'Ungrouped';
            const trimmed = input.trim();
            const key = trimmed.toLowerCase();
            const found = state.products.find(p => p.group && p.group.toLowerCase() === key);
            if (found) return found.group;
            // Capitalize first letter of each word for new groups
            return trimmed.split(' ').map(s => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()).join(' ');
        },

        init() {
            this.loadProducts();
            this.updateGroupDropdown();
            this.setupEventListeners();
            this.setupInventorySearchAutocomplete();
            this.setupAutocomplete();
			this.setupImportExport();
            this.expandedGroups = []; // Track which product groups are expanded
            this.expandedProducts = []; // Track which individual products are expanded
            this.expandedProductsInGroup = {}; // Track which products within groups are expanded
        },
        
        loadProducts() {
            // Load products from localStorage
            const savedProducts = localStorage.getItem('noble_king_products');
            if (savedProducts) {
                state.products = JSON.parse(savedProducts);
            } else {
                // Initialize with some sample products
                state.products = [
                    { id: 1, name: 'Premium Rice 5kg', price: 45.00, shopStock: 20, warehouseStock: 100 },
                    { id: 2, name: 'Cooking Oil 1L', price: 12.50, shopStock: 15, warehouseStock: 80 },
                    { id: 3, name: 'Sugar 2kg', price: 8.75, shopStock: 25, warehouseStock: 150 }
                ];
                this.saveProducts();
            }
            this.updateProductsTable();
        },
        
        saveProducts() {
            localStorage.setItem('noble_king_products', JSON.stringify(state.products));
        },
        
        addProduct(name, model, price, shopStock = 0, warehouseStock = 0, group = '') {
            // Check if product with same name and model exists
            const existingProduct = state.products.find(p => p.name.toLowerCase() === name.toLowerCase() && p.model.toLowerCase() === model.toLowerCase());
            if (existingProduct) {
                this.showToast(`Product "${name}" with model "${model}" already exists.`, 'error');
                return null;
            }

            
            // Normalize group name (case-insensitive)
            group = this.normalizeGroupName(group);

            const newProduct = {
                id: Date.now(),
                name: name.trim(),
                model: model.trim(),
                price: parseFloat(price),
                shopStock: parseInt(shopStock) || 0,
                warehouseStock: parseInt(warehouseStock) || 0,
                group: group.trim() || 'Ungrouped',
                lastUpdated: new Date().toISOString()
            };
            
            state.products.push(newProduct);
            this.saveProducts();
            this.updateProductsTable();
            this.updateGroupDropdown();
            this.showToast(`Product "${newProduct.name}" added to inventory`, 'success');
            return newProduct;
        },
        
        updateProduct(id, name, price, shopStock = 0, warehouseStock = 0, group = '') {
            const productIndex = state.products.findIndex(p => p.id === id);
            if (productIndex === -1) return null;
            // Normalize group name in a case-insensitive way to avoid duplicate groups
            group = this.normalizeGroupName(group);

            state.products[productIndex] = {
                ...state.products[productIndex],
                name: name.trim(),
                price: parseFloat(price),
                shopStock: parseInt(shopStock) || 0,
                warehouseStock: parseInt(warehouseStock) || 0,
                group: group.trim() || 'Ungrouped',
                lastUpdated: new Date().toISOString()
            };
            
            this.saveProducts();
            this.updateProductsTable();
            this.updateGroupDropdown();
            return state.products[productIndex];
        },
        
        updateProductsTable(sortBy, sortDir) {
            const tbody = document.getElementById('products-table-body');
            if (!tbody) return;

            if (state.products.length === 0) {
                // Table has 6 columns: Product, Price, Shop Stock, Warehouse Stock, Last Updated, Actions
                tbody.innerHTML = '<tr><td colspan="6" class="text-center">No products found</td></tr>';
                return;
            }
            
            // Get search query from search input
            const searchInput = document.getElementById('search-products');
            const searchQuery = searchInput ? searchInput.value.trim().toLowerCase() : '';
            
            // Filter products based on search query (both name and model)
            let filteredProducts = state.products;
            if (searchQuery) {
                filteredProducts = state.products.filter(product => {
                    const productName = product.name.toLowerCase();
                    const modelName = (product.model || '').toLowerCase();
                    return productName.includes(searchQuery) || modelName.includes(searchQuery);
                });
            }
            
            // Group products by group field, fallback to name if no group
            const groupedProducts = {};
            filteredProducts.forEach(product => {
                const totalStock = product.shopStock + product.warehouseStock;
                product.totalStock = totalStock;
                product.totalValue = totalStock * product.price;
                product.status = totalStock === 0 ? 'Out of Stock' : totalStock < 10 ? 'Low Stock' : 'In Stock';
                
                // Use group field if available, otherwise use product name
                const groupKey = product.group && product.group !== 'Ungrouped' ? product.group : product.name;
                
                if (!groupedProducts[groupKey]) {
                    groupedProducts[groupKey] = [];
                }
                groupedProducts[groupKey].push(product);
            });

            // Convert grouped products to array for sorting
            let sortedProducts = Object.keys(groupedProducts).map(groupName => {
                const products = groupedProducts[groupName];
                const firstProduct = products[0];
                
                // Calculate combined totals
                const totalShopStock = products.reduce((sum, p) => sum + p.shopStock, 0);
                const totalWarehouseStock = products.reduce((sum, p) => sum + p.warehouseStock, 0);
                const totalStock = totalShopStock + totalWarehouseStock;
                const totalValue = products.reduce((sum, p) => sum + p.totalValue, 0);
                const status = totalStock === 0 ? 'Out of Stock' : totalStock < 10 ? 'Low Stock' : 'In Stock';
                
                return {
                    name: groupName,
                    products: products,
                    shopStock: totalShopStock,
                    warehouseStock: totalWarehouseStock,
                    totalStock: totalStock,
                    totalValue: totalValue,
                    status: status,
                    price: firstProduct.price, // Use first product's price as base
                    category: firstProduct.category,
                    supplier: firstProduct.supplier,
                    lastUpdated: firstProduct.lastUpdated,
                    id: firstProduct.id
                };
            });

            if (sortBy && sortDir) {
                sortedProducts.sort((a, b) => {
                    const valA = typeof a[sortBy] === 'string' ? a[sortBy].toLowerCase() : a[sortBy];
                    const valB = typeof b[sortBy] === 'string' ? b[sortBy].toLowerCase() : b[sortBy];

                    if (valA < valB) return sortDir === 'asc' ? -1 : 1;
                    if (valA > valB) return sortDir === 'asc' ? 1 : -1;
                    return 0;
                });
            }

            // Apply additional filters
            const inStockOnly = document.getElementById('in-stock-filter')?.checked;

            let finalFilteredProducts = sortedProducts;
            if (inStockOnly) {
                finalFilteredProducts = sortedProducts.filter(p => p.totalStock > 0);
            }

            tbody.innerHTML = finalFilteredProducts.map(groupedProduct => {
                const statusClass = groupedProduct.totalStock === 0 ? 'text-red' : groupedProduct.totalStock < 10 ? 'text-orange' : 'text-green';
                let lastUpdatedText = 'N/A';
                if (groupedProduct.lastUpdated) {
                    const updatedDate = new Date(groupedProduct.lastUpdated);
                    const now = new Date();
                    const diffSeconds = Math.floor((now - updatedDate) / 1000);
                    if (diffSeconds < 60) {
                        lastUpdatedText = 'Just now';
                    } else if (diffSeconds < 3600) {
                        lastUpdatedText = `${Math.floor(diffSeconds / 60)}m ago`;
                    } else if (diffSeconds < 86400) {
                        lastUpdatedText = `${Math.floor(diffSeconds / 3600)}h ago`;
                    } else {
                        lastUpdatedText = updatedDate.toLocaleDateString();
                    }
                }

                // Create model dropdown if multiple models exist
                let modelDisplay = '';
                if (groupedProduct.products.length > 1) {
                    const modelOptions = groupedProduct.products.map(p => 
                        `<option value="${p.id}">${p.model || 'No Model'} - Shop: ${p.shopStock} | Warehouse: ${p.warehouseStock}</option>`
                    ).join('');
                    modelDisplay = `
                        <div class="model-dropdown-container">
                            <select class="model-dropdown" onchange="ProductManager.showModelDetails('${groupedProduct.name}', this.value)">
                                <option value="">Select Model (${groupedProduct.products.length} available)</option>
                                ${modelOptions}
                            </select>
                        </div>
                    `;
                } else {
                    modelDisplay = `<span class="single-model">${groupedProduct.products[0].model || 'N/A'}</span>`;
                }

                // Check if this is a group (multiple products with same group name) or individual product
                const isGroup = groupedProduct.products.length > 1 || (groupedProduct.products[0].group && groupedProduct.products[0].group !== 'Ungrouped');
                
                if (isGroup) {
                    // This is a group - show group header with product dropdown
                    return `
                        <tr>
                            <td>
                                <div class="product-group-cell">
                                    <div class="group-header" onclick="ProductManager.toggleProductGroup('${groupedProduct.name}')" style="cursor: pointer; display: flex; align-items: center; gap: 8px;">
                                        <svg class="expand-icon ${this.expandedGroups && this.expandedGroups.includes(groupedProduct.name) ? 'expanded' : ''}" width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="transition: transform 0.2s;">
                                            <path d="M9 18L15 12L9 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                        </svg>
                                        <strong>${groupedProduct.name}</strong>
                                        <span class="group-count">(${groupedProduct.products.length} products)</span>
                                    </div>
                                    ${this.expandedGroups && this.expandedGroups.includes(groupedProduct.name) ? `
                                        <div class="group-products" style="margin-top: 8px; margin-left: 24px;">
                                            ${this.generateProductDropdown(groupedProduct)}
                                        </div>
                                    ` : ''}
                                </div>
                            </td>
                            <td class="text-right">GHS ${groupedProduct.price.toFixed(2)}</td>
                            <td class="text-right">${groupedProduct.shopStock}</td>
                            <td class="text-right">${groupedProduct.warehouseStock}</td>
                            <td>${lastUpdatedText}</td>
                            <td class="no-print">
                                <div class="flex gap-2">
                                    <!-- Edit is available per-model inside the expanded models list -->
                                </div>
                            </td>
                        </tr>
                    `;
                } else {
                    // This is an individual product - show product without expand arrow
                    const product = groupedProduct.products[0];
                    // Show model (if any) inline with the product name to avoid adding an extra table column
                    const modelInline = product.model ? `<span class="product-model" style="margin-left:8px; font-size:0.9em; color:var(--text-tertiary);">${product.model}</span>` : '';
                    return `
                        <tr>
                            <td>
                                <div class="product-cell">
                                    <div class="product-name" style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                                        <div style="display:flex; align-items:center; gap:8px;"><strong>${product.name}</strong>${modelInline}</div>
                                    </div>
                                </div>
                            </td>
                            <td class="text-right">GHS ${product.price.toFixed(2)}</td>
                            <td class="text-right">${product.shopStock}</td>
                            <td class="text-right">${product.warehouseStock}</td>
                            <td>${lastUpdatedText}</td>
                            <td class="no-print">
                                <div class="flex gap-2">
                                    <button class="btn btn-sm btn-secondary product-edit-btn" data-product-id="${product.id}" title="Edit product">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <path d="M11 4H4C3.46957 4 2.96086 4.21071 2.58579 4.58579C2.21071 4.96086 2 5.46957 2 6V20C2 20.5304 2.21071 21.0391 2.58579 21.4142C2.96086 21.7893 3.46957 22 4 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V13" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                            <path d="M18.5 2.50001C18.8978 2.10219 19.4374 1.87869 20 1.87869C20.5626 1.87869 21.1022 2.10219 21.5 2.50001C21.8978 2.89784 22.1213 3.4374 22.1213 4.00001C22.1213 4.56262 21.8978 5.10219 21.5 5.50001L12 15L8 16L9 12L18.5 2.50001Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                        </svg>
                                    </button>
                                    <button class="btn btn-sm btn-danger product-delete-btn" data-product-id="${product.id}" title="Delete product">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <polyline points="3,6 5,6 21,6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                            <path d="M8 6V4C8 3.46957 8.21071 2.96086 8.58579 2.58579C8.96086 2.21071 9.46957 2 10 2H14C14.5304 2 15.0391 2.21071 15.4142 2.58579C15.7893 2.96086 16 3.46957 16 4V6M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6H19Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                            <line x1="10" y1="11" x2="10" y2="17" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                            <line x1="14" y1="11" x2="14" y2="17" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                        </svg>
                                    </button>
                                </div>
                            </td>
                        </tr>
                    `;
                }
            }).join('');
        },
        
        setupEventListeners() {
            // Event delegation for edit and delete buttons
            document.addEventListener('click', (e) => {
                // Handle edit button clicks
                const editBtn = e.target.closest('.product-edit-btn');
                if (editBtn) {
                    e.preventDefault();
                    const productId = editBtn.getAttribute('data-product-id');
                    if (productId) {
                        this.editProduct(parseInt(productId));
                    }
                }
                
                // Handle delete button clicks
                const deleteBtn = e.target.closest('.product-delete-btn');
                if (deleteBtn) {
                    e.preventDefault();
                    const productId = deleteBtn.getAttribute('data-product-id');
                    if (productId) {
                        this.deleteProduct(parseInt(productId));
                    }
                }
            });
            
            const productForm = document.getElementById('product-form');
            if (productForm) {
                productForm.addEventListener('submit', (e) => {
      e.preventDefault();
                    
                    const name = document.getElementById('product-name').value.trim();
                    const model = document.getElementById('product-model').value.trim();
                    const price = document.getElementById('product-price').value;
                    const shopStock = document.getElementById('shop-quantity').value;
                    const warehouseStock = document.getElementById('warehouse-quantity').value;
                    let group = document.getElementById('product-group-input').value.trim();
                    // Normalize group before using so casing is unified and duplicates avoided
                    group = this.normalizeGroupName(group);
                    const productId = document.getElementById('product-id').value;
                    
                    if (!name || !price) {
                        this.showToast('Please fill in product name and price', 'error');
                        return;
                    }
                    
                    if (productId) {
                        // Update existing product
                        this.updateProduct(parseInt(productId), name, price, shopStock, warehouseStock, group);
                        this.showToast('Product updated successfully!', 'success');
                    } else {
                        // Add new product (addProduct shows its own toast)
                        this.addProduct(name, model, price, shopStock, warehouseStock, group);
                    }
                    
                    productForm.reset();
                    document.getElementById('product-id').value = '';
                    
                    // Reset button text
                    const submitBtn = document.querySelector('#save-product-btn .btn-text');
                    if (submitBtn) submitBtn.textContent = 'Add Product';
                });
            }

            // Ensure product group input auto-normalizes on blur (maps to existing group if present)
            const groupInput = document.getElementById('product-group-input');
            if (groupInput) {
                groupInput.addEventListener('blur', (e) => {
                    const val = (e.target.value || '').toString().trim();
                    if (!val) return;
                    const normalized = this.normalizeGroupName(val);
                    if (normalized !== val) {
                        e.target.value = normalized;
                    } else {
                        // Still set the display to the normalized capitalization
                        e.target.value = normalized;
                    }
                    // Refresh datalist so user sees canonical group
                    this.updateGroupDropdown();
                });
            }
            
            // Close attendants modal
            const attendantsModalClose = document.getElementById('attendants-modal-close');
            if (attendantsModalClose) {
                attendantsModalClose.addEventListener('click', () => {
                    this.closeAttenданtsModal();
                });
            }
            
            // Refresh attendants list
            const refreshAttenданtsBtn = document.getElementById('refresh-attendants-btn');
            if (refreshAttenданtsBtn) {
                refreshAttenданtsBtn.addEventListener('click', () => {
                    this.loadAttendants();
                    ProductManager.showToast('Attendants list refreshed!', 'success');
                });
            }
            
            // Close profile modal
            const profileModalClose = document.getElementById('profile-modal-close');
            if (profileModalClose) {
                profileModalClose.addEventListener('click', () => {
                    this.closeProfileModal();
                });
            }
            
            // Profile actions
            const changePasswordBtn = document.getElementById('change-password-btn');
            if (changePasswordBtn) {
                changePasswordBtn.addEventListener('click', () => {
                    this.changePassword();
                });
            }
            
            const deleteAccountBtn = document.getElementById('delete-account-btn');
            if (deleteAccountBtn) {
                deleteAccountBtn.addEventListener('click', () => {
                    this.deleteUserAccount();
                });
            }

            // Search and filter listeners
            const searchInput = document.getElementById('search-products');
            if (searchInput) {
                searchInput.addEventListener('input', () => {
                    this.updateProductsTable();
                });
            }

            const inStockFilter = document.getElementById('in-stock-filter');
            if (inStockFilter) {
                inStockFilter.addEventListener('change', () => {
                    this.updateProductsTable();
                });
            }
        },

		setupImportExport() {
			const exportBtn = document.getElementById('export-data-btn');
			const importBtn = document.getElementById('import-data-btn');
			const fileInput = document.getElementById('import-file-input');

			if (exportBtn) {
				exportBtn.addEventListener('click', () => {
					try {
						// Generate simple PDF using a minimal printable HTML and window.print()
						const win = window.open('', '_blank');
						if (!win) throw new Error('Popup blocked');
						const date = new Date().toISOString().slice(0,10);
						const rows = state.products.map(p => `<tr><td>${p.name}</td><td style="text-align:right">GHS ${p.price.toFixed(2)}</td><td style="text-align:right">${p.shopStock}</td><td style="text-align:right">${p.warehouseStock}</td><td style="text-align:right">${(p.shopStock + p.warehouseStock)}</td></tr>`).join('');
						win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Inventory ${date}</title><style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,Ubuntu,Cantarell,Noto Sans,sans-serif;padding:24px}h1{font-size:18px;margin:0 0 12px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #e5e7eb;padding:8px;font-size:12px}th{text-align:left;background:#f8fafc}tfoot td{font-weight:600}</style></head><body><h1>Noble King Inventory — ${date}</h1><table><thead><tr><th>Product</th><th style="text-align:right">Price</th><th style="text-align:right">Shop</th><th style="text-align:right">Warehouse</th><th style="text-align:right">Total</th></tr></thead><tbody>${rows}</tbody></table></body></html>`);
						win.document.close();
						win.focus();
						// Give the new window a tick to render before print
						setTimeout(() => { win.print(); win.close(); }, 300);
						this.showToast('Exported PDF preview (use system print to save)', 'success');
					} catch (err) {
						console.error(err);
						this.showToast('Failed to generate PDF', 'error');
					}
				});
			}

			if (importBtn && fileInput) {
				importBtn.addEventListener('click', () => fileInput.click());
				fileInput.addEventListener('change', async (e) => {
					const file = e.target.files && e.target.files[0];
					if (!file) return;
					try {
						const text = await file.text();
						const data = JSON.parse(text);
						if (!data || !Array.isArray(data.products)) {
							throw new Error('Invalid file format');
						}
						state.products = data.products;
						this.saveProducts();
						this.updateProductsTable();
            this.updateGroupDropdown();
						this.showToast('Imported inventory data', 'success');
					} catch (err) {
						console.error(err);
						this.showToast('Failed to import data. Please select a valid JSON file.', 'error');
					} finally {
						fileInput.value = '';
					}
				});
			}
		},

        setupInventorySearchAutocomplete() {
            const searchInput = document.getElementById('search-products');
            const suggestionsContainer = document.getElementById('inventory-search-suggestions');

            if (!searchInput || !suggestionsContainer) return;

            let highlightedIndex = -1;

            searchInput.addEventListener('input', (e) => {
                const query = e.target.value.trim().toLowerCase();
                this.updateProductsTable(); // Filter table as user types

                if (query.length < 1) {
                    suggestionsContainer.hidden = true;
                    return;
                }

                // Search both product names and model names
                const suggestions = state.products
                    .filter(p => {
                        const productName = p.name.toLowerCase();
                        const modelName = (p.model || '').toLowerCase();
                        return productName.includes(query) || modelName.includes(query);
                    })
                    .slice(0, 8); // Show more suggestions since we're searching both names and models

                if (suggestions.length === 0) {
                    suggestionsContainer.hidden = true;
                    return;
                }

                suggestionsContainer.innerHTML = suggestions.map(product => {
                    const name = product.name;
                    const model = product.model || 'No Model';
                    const highlightedName = name.replace(
                        new RegExp(`(${query})`, 'gi'),
                        '<strong>$1</strong>'
                    );
                    const highlightedModel = model.replace(
                        new RegExp(`(${query})`, 'gi'),
                        '<strong>$1</strong>'
                    );
                    
                    // Determine if the match was on name or model
                    const isModelMatch = model.toLowerCase().includes(query) && !name.toLowerCase().includes(query);
                    
                    return `<div class="suggestion-item" data-name="${name}" data-model="${model}">
                        <div class="suggestion-name">${highlightedName}</div>
                        <div class="suggestion-model">Model: ${highlightedModel}</div>
                        <div class="suggestion-details">
                            <span class="suggestion-price">GHS ${product.price.toFixed(2)}</span>
                            <span class="suggestion-stock">${product.shopStock + product.warehouseStock} left</span>
                            ${isModelMatch ? '<span class="suggestion-match-type">Model Match</span>' : ''}
                        </div>
                    </div>`;
                }).join('');

                suggestionsContainer.hidden = false;
                highlightedIndex = -1;

                suggestionsContainer.querySelectorAll('.suggestion-item').forEach(item => {
                    item.addEventListener('click', () => {
                        searchInput.value = item.dataset.name;
                        suggestionsContainer.hidden = true;
                        this.updateProductsTable();
                        searchInput.focus();
                    });
                });
            });

            // Hide suggestions when clicking away
            document.addEventListener('click', (e) => {
                if (!searchInput.contains(e.target) && !suggestionsContainer.contains(e.target)) {
                    suggestionsContainer.hidden = true;
                }
            });
        },

        changePassword() {
            if (!state.currentUser) return;

            const oldPassword = prompt('Please enter your current password:');
            if (oldPassword === null) return; // User cancelled

            // Find the user in either default or registered lists
            const registeredUsers = JSON.parse(localStorage.getItem('noble_king_users') || '[]');
            const defaultUsers = [
                { username: 'manager', password: '1234' },
                { username: 'assistant', password: '1111' }
            ];

            let userRecord = registeredUsers.find(u => u.username === state.currentUser.username);
            let isDefault = false;
            if (!userRecord) {
                userRecord = defaultUsers.find(u => u.username === state.currentUser.username);
                isDefault = true;
            }

            if (!userRecord || userRecord.password !== oldPassword) {
                ProductManager.showToast('Incorrect current password. Please try again.', 'error');
                return;
            }

            const newPassword = prompt('Enter your new password (at least 4 characters):');
            if (newPassword === null) return;

            if (newPassword.length < 4) {
                ProductManager.showToast('New password must be at least 4 characters long.', 'error');
                return;
            }

            const confirmNewPassword = prompt('Confirm your new password:');
            if (confirmNewPassword === null) return;

            if (newPassword !== confirmNewPassword) {
                ProductManager.showToast('New passwords do not match.', 'error');
                return;
            }

            // Update the password
            if (isDefault) {
                ProductManager.showToast('Cannot change password for a system default account in this demo.', 'info');
            } else {
                const userIndex = registeredUsers.findIndex(u => u.username === state.currentUser.username);
                registeredUsers[userIndex].password = newPassword;
                localStorage.setItem('noble_king_users', JSON.stringify(registeredUsers));
                ProductManager.showToast('Password changed successfully!', 'success');
            }
        },
        
        setupAutocomplete() {
            const productNameInput = document.getElementById('product-name');
            const autocompleteDropdown = document.getElementById('product-name-autocomplete');
            
            if (productNameInput && autocompleteDropdown) {
                let highlightedIndex = -1;
                
                productNameInput.addEventListener('input', (e) => {
                    const query = e.target.value.trim().toLowerCase();
                    
                    // Show suggestions after typing just 1 character
                    if (query.length < 1) {
                        autocompleteDropdown.classList.remove('show');
                        return;
                    }
                    
                    // Filter existing products
                    const suggestions = state.products
                        .filter(product => product.name.toLowerCase().includes(query))
                        .slice(0, 8); // Show more suggestions
                    
                    if (suggestions.length === 0) {
                        autocompleteDropdown.classList.remove('show');
                        return;
                    }
                    
                    // Build suggestions HTML with highlighting
                    const suggestionsHTML = suggestions.map((product, index) => {
                        const name = product.name;
                        const highlightedName = name.replace(
                            new RegExp(`(${query})`, 'gi'),
                            '<strong>$1</strong>'
                        );
                        return `<div class="autocomplete-item" data-index="${index}" data-name="${name}" title="${name}">
                            ${highlightedName}
                            <span class="product-price">GHS ${product.price.toFixed(2)}</span>
                        </div>`;
                    }).join('');
                    
                    autocompleteDropdown.innerHTML = suggestionsHTML;
                    autocompleteDropdown.classList.add('show');
                    highlightedIndex = -1;
                    
                    // Add click listeners to suggestions
                    autocompleteDropdown.querySelectorAll('.autocomplete-item').forEach(item => {
                        item.addEventListener('click', () => {
                            productNameInput.value = item.dataset.name;
                            autocompleteDropdown.classList.remove('show');
                            
                            // Auto-fill price if it's a new product form (not editing)
                            const productId = document.getElementById('product-id').value;
                            if (!productId) {
                                const selectedProduct = state.products.find(p => p.name === item.dataset.name);
                                if (selectedProduct) {
                                    document.getElementById('product-price').value = selectedProduct.price;
                                    document.getElementById('shop-quantity').value = selectedProduct.shopStock;
                                    document.getElementById('warehouse-quantity').value = selectedProduct.warehouseStock;
                                }
                            }
                        });
                    });
                });
                
                // Handle keyboard navigation
                productNameInput.addEventListener('keydown', (e) => {
                    const items = autocompleteDropdown.querySelectorAll('.autocomplete-item');
                    
                    if (e.key === 'ArrowDown') {
      e.preventDefault();
                        highlightedIndex = Math.min(highlightedIndex + 1, items.length - 1);
                        this.updateHighlight(items, highlightedIndex);
                    } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        highlightedIndex = Math.max(highlightedIndex - 1, -1);
                        this.updateHighlight(items, highlightedIndex);
                    } else if (e.key === 'Enter' && highlightedIndex >= 0) {
                        e.preventDefault();
                        const selectedItem = items[highlightedIndex];
                        if (selectedItem) {
                            productNameInput.value = selectedItem.dataset.name;
                            autocompleteDropdown.classList.remove('show');
                        }
                    } else if (e.key === 'Escape') {
                        autocompleteDropdown.classList.remove('show');
                        highlightedIndex = -1;
                    }
                });
                
                // Close autocomplete when clicking outside
                document.addEventListener('click', (e) => {
                    if (!productNameInput.contains(e.target) && !autocompleteDropdown.contains(e.target)) {
                        autocompleteDropdown.classList.remove('show');
      }
    });
  }
        },
        
        updateHighlight(items, index) {
            items.forEach((item, i) => {
                if (i === index) {
                    item.classList.add('highlighted');
                } else {
                    item.classList.remove('highlighted');
                }
            });
        },
        
        closeAttenданtsModal() {
            const modal = document.getElementById('attendants-modal');
            if (modal) {
                modal.classList.remove('active');
                modal.setAttribute('hidden', '');
                document.body.style.overflow = '';
            }
        },
        
        closeProfileModal() {
            const modal = document.getElementById('profile-modal');
            if (modal) {
                modal.classList.remove('active');
                modal.setAttribute('hidden', '');
                document.body.style.overflow = '';
            }
        },
        
        deleteUserAccount() {
            if (!state.currentUser) return;
            
            const user = state.currentUser;
            
            // Don't allow deletion of default accounts
            if (['manager', 'assistant'].includes(user.username)) {
                this.showToast('Cannot delete system default accounts!', 'error');
                return;
            }
            
            // Confirm deletion
            if (confirm(`Are you sure you want to delete your account "${user.username}"? This action cannot be undone and you will be logged out immediately.`)) {
                // Remove user from registered users
                const registeredUsers = JSON.parse(localStorage.getItem('noble_king_users') || '[]');
                const updatedUsers = registeredUsers.filter(u => u.username !== user.username);
                localStorage.setItem('noble_king_users', JSON.stringify(updatedUsers));
                
                // Show success message and logout
                this.showToast('Account deleted successfully!', 'success');
                
                // Close modal and logout after a short delay
                this.closeProfileModal();
                setTimeout(() => {
                    Auth.logout();
                }, 1500);
            }
        },
        
        editProduct(productId) {
            const product = state.products.find(p => p.id == productId);
            if (!product) return;
            
            // Fill the form with product data
            document.getElementById('product-name').value = product.name;
            document.getElementById('product-model').value = product.model || '';
            document.getElementById('product-price').value = product.price;
            document.getElementById('shop-quantity').value = product.shopStock;
            document.getElementById('warehouse-quantity').value = product.warehouseStock;
            document.getElementById('product-group-input').value = product.group || '';
            
            // Store the product ID for updating
            document.getElementById('product-id').value = productId;
            
            // Change button text to "Update Product"
            const submitBtn = document.querySelector('#save-product-btn .btn-text');
            if (submitBtn) submitBtn.textContent = 'Update Product';
            
            // Scroll to form
            document.getElementById('product-form').scrollIntoView({ behavior: 'smooth' });
        },
        
        deleteProduct(productId) {
            const product = state.products.find(p => p.id == productId);
            if (!product) return;
            
            // Confirm deletion
            if (confirm(`Are you sure you want to delete "${product.name}"? This action cannot be undone.`)) {
                const productIndex = state.products.findIndex(p => p.id === productId);
                if (productIndex !== -1) {
                    state.products.splice(productIndex, 1);
                    this.saveProducts();
                    this.updateProductsTable();
            this.updateGroupDropdown();
                    this.showToast(`"${product.name}" has been deleted successfully!`, 'success');
                }
            }
        },
        
        showToast(message, type = 'info') {
            const toastContainer = document.getElementById('toast-container');
            if (!toastContainer) return;
            
            const toast = document.createElement('div');
            toast.className = `toast toast-${type}`;
            toast.innerHTML = `
                <div class="toast-content">
                    <div class="toast-message">${message}</div>
                    <button class="toast-close" aria-label="Close notification">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><line x1="18" y1="6" x2="6" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
                    </button>
                </div>
            `;
            
            toastContainer.appendChild(toast);
            
            // Trigger the animation
            setTimeout(() => toast.classList.add('show'), 10);

            const removeToast = () => {
                toast.classList.remove('show');
                // Remove from DOM after transition
                toast.addEventListener('transitionend', () => toast.remove());
            };
            
            const timeoutId = setTimeout(removeToast, 3000);

            // Close button functionality
            const closeBtn = toast.querySelector('.toast-close');
            if (closeBtn) {
                closeBtn.addEventListener('click', () => {
                    if (toast.parentNode) {
                        toast.parentNode.removeChild(toast);
                    }
                    clearTimeout(timeoutId);
                });
            }
        },
        
        toggleProductGroup(groupName) {
            if (!this.expandedGroups) {
                this.expandedGroups = [];
            }
            
            const index = this.expandedGroups.indexOf(groupName);
            if (index > -1) {
                this.expandedGroups.splice(index, 1);
            } else {
                this.expandedGroups.push(groupName);
            }
            
            // Refresh the table to show/hide expanded rows
            this.updateProductsTable();
        },
        
        generateExpandedProductRows(groupedProduct) {
            return groupedProduct.products.map(product => {
                const totalStock = product.shopStock + product.warehouseStock;
                const statusClass = totalStock === 0 ? 'text-red' : totalStock < 10 ? 'text-orange' : 'text-green';
                const status = totalStock === 0 ? 'Out of Stock' : totalStock < 10 ? 'Low Stock' : 'In Stock';
                
                let lastUpdatedText = 'N/A';
                if (product.lastUpdated) {
                    const updatedDate = new Date(product.lastUpdated);
                    const now = new Date();
                    const diffSeconds = Math.floor((now - updatedDate) / 1000);
                    if (diffSeconds < 60) {
                        lastUpdatedText = 'Just now';
                    } else if (diffSeconds < 3600) {
                        lastUpdatedText = `${Math.floor(diffSeconds / 60)}m ago`;
                    } else if (diffSeconds < 86400) {
                        lastUpdatedText = `${Math.floor(diffSeconds / 3600)}h ago`;
                    } else {
                        lastUpdatedText = updatedDate.toLocaleDateString();
                    }
                }
                
                // Ensure expanded detail rows have the same number of columns as the table header (6)
                // Header columns: Product Name | Price | Shop Stock | Warehouse Stock | Last Updated | Actions
                return `
                    <tr class="product-detail-row" style="background-color: var(--surface-secondary);">
                        <td style="padding-left: 2rem; vertical-align: middle;">
                            <div class="product-detail-cell" style="display:flex; align-items:center; gap:8px;">
                                <span class="model-indicator" aria-hidden="true">└─</span>
                                <div>
                                    <div class="model-name" style="font-weight:600">${product.model || 'No Model'}</div>
                                    <div class="model-meta" style="font-size:12px; color:var(--text-tertiary);">
                                        ${totalStock} total • ${product.name}
                                    </div>
                                </div>
                            </div>
                        </td>
                        <td class="text-right" style="vertical-align: middle;">GHS ${product.price.toFixed(2)}</td>
                        <td class="text-right" style="vertical-align: middle;">${product.shopStock}</td>
                        <td class="text-right" style="vertical-align: middle;">${product.warehouseStock}</td>
                        <td style="vertical-align: middle;">${lastUpdatedText}</td>
                        <td class="no-print" style="vertical-align: middle;">
                            <div class="flex gap-2">
                                <button class="btn btn-sm btn-secondary product-edit-btn" data-product-id="${product.id}" title="Edit product">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M11 4H4C3.46957 4 2.96086 4.21071 2.58579 4.58579C2.96086 4.96086 2 5.46957 2 6V20C2 20.5304 2.21071 21.0391 2.58579 21.4142C2.96086 21.7893 3.46957 22 4 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V13" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                        <path d="M18.5 2.50001C18.8978 2.10219 19.4374 1.87869 20 1.87869C20.5626 1.87869 21.1022 2.10219 21.5 2.50001C21.8978 2.89784 22.1213 3.4374 22.1213 4.00001C22.1213 4.56262 21.8978 5.10219 21.5 5.50001L12 15L8 16L9 12L18.5 2.50001Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                    </svg>
                                </button>
                                <button class="btn btn-sm btn-danger product-delete-btn" data-product-id="${product.id}" title="Delete product">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <polyline points="3,6 5,6 21,6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                        <path d="M8 6V4C8 3.46957 8.21071 2.96086 8.58579 2.58579C8.96086 2.21071 9.46957 2 10 2H14C14.5304 2 15.0391 2.21071 15.4142 2.58579C15.7893 2.96086 16 3.46957 16 4V6M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6H19Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                    </svg>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');
        },
        
        generateProductDropdown(groupedProduct) {
            // Group products by name within the group
            const productsByName = {};
            groupedProduct.products.forEach(product => {
                if (!productsByName[product.name]) {
                    productsByName[product.name] = [];
                }
                productsByName[product.name].push(product);
            });
            
            return Object.keys(productsByName).map(productName => {
                const products = productsByName[productName];
                const hasMultipleModels = products.length > 1;
                
                return `
                    <div class="product-dropdown-item">
                        <div class="product-item" onclick="ProductManager.toggleProductInGroup('${productName}', '${groupedProduct.name}')" style="cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 4px 0;">
                            <svg class="expand-icon ${this.expandedProductsInGroup && this.expandedProductsInGroup[`${groupedProduct.name}-${productName}`] ? 'expanded' : ''}" width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="transition: transform 0.2s;">
                                <path d="M9 18L15 12L9 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                            <span class="product-name-text">${productName}</span>
                            ${hasMultipleModels ? `<span class="model-count">(${products.length} models)</span>` : ''}
                        </div>
                        ${this.expandedProductsInGroup && this.expandedProductsInGroup[`${groupedProduct.name}-${productName}`] ? `
                                    <div class="models-dropdown" style="margin-left: 22px; margin-top: 6px;">
                                        <div class="models-list" style="display:flex; flex-direction:column; gap:6px;">
                                            ${products.map(product => `
                                                <div class="model-row" style="display:flex; align-items:center; justify-content:space-between; gap:12px; padding:8px; border-radius:6px; background:var(--surface-primary);">
                                                    <div style="display:flex; flex-direction:column;">
                                                        <div style="font-weight:600">${product.model || 'No Model'}</div>
                                                        <div style="font-size:12px; color:var(--text-tertiary);">${product.shopStock + product.warehouseStock} in stock • GHS ${product.price.toFixed(2)}</div>
                                                    </div>
                                                    <div style="display:flex; gap:8px; align-items:center;">
                                                        <button class="btn btn-sm btn-secondary" title="Edit model" onclick="ProductManager.editProduct(${product.id})">Edit</button>
                                                        <button class="btn btn-sm btn-danger" title="Delete model" onclick="ProductManager.deleteProduct(${product.id})">Delete</button>
                                                    </div>
                                                </div>
                                            `).join('')}
                                        </div>
                                    </div>
                                ` : ''}
                    </div>
                `;
            }).join('');
        },
        
        toggleProductInGroup(productName, groupName) {
            if (!this.expandedProductsInGroup) {
                this.expandedProductsInGroup = {};
            }
            
            const key = `${groupName}-${productName}`;
            if (this.expandedProductsInGroup[key]) {
                delete this.expandedProductsInGroup[key];
            } else {
                this.expandedProductsInGroup[key] = true;
            }
            
            // Refresh the table to show/hide expanded models
            this.updateProductsTable();
        },
        
        toggleProductModels(productId) {
            if (!this.expandedProducts) {
                this.expandedProducts = [];
            }
            
            const index = this.expandedProducts.indexOf(productId);
            if (index > -1) {
                this.expandedProducts.splice(index, 1);
            } else {
                this.expandedProducts.push(productId);
            }
            
            // Refresh the table to show/hide expanded models
            this.updateProductsTable();
        },
        
        showModelDetails(productName, productId, groupName) {
            if (!productId) {
                // Hide model info if no selection
                const modelInfo = document.getElementById(`model-info-${productName.replace(/\s+/g, '-')}`);
                if (modelInfo) {
                    modelInfo.style.display = 'none';
                }
                return;
            }
            
            // Find the selected product
            const product = state.products.find(p => p.id == productId);
            if (!product) return;
            
            // Update the model info display
            const modelInfo = document.getElementById(`model-info-${productName.replace(/\s+/g, '-')}`);
            const selectedModel = document.getElementById(`selected-model-${productName.replace(/\s+/g, '-')}`);
            const selectedPrice = document.getElementById(`selected-price-${productName.replace(/\s+/g, '-')}`);
            const selectedStock = document.getElementById(`selected-stock-${productName.replace(/\s+/g, '-')}`);
            
            if (modelInfo && selectedModel && selectedPrice && selectedStock) {
                selectedModel.textContent = product.model || 'No Model';
                selectedPrice.textContent = `GHS ${product.price.toFixed(2)}`;
                selectedStock.textContent = `${product.shopStock + product.warehouseStock} left`;
                modelInfo.style.display = 'block';
            }
        }
    };
    
    // Make ProductManager globally accessible for onclick handlers
    window.ProductManager = ProductManager;
    window.Auth = Auth;
    
    // ===== SALES MANAGER =====
    const SalesManager = {
        init() {
            this.loadSales();
            this.setupEventListeners();
            this.setupAutocomplete();
            this.updateSalesTable();
            this.setupDailyReset();
            this.cart = []; // Initialize shopping cart
        },
        
        loadSales() {
            const today = new Date().toISOString().split('T')[0];
            const salesKey = `noble_king_sales_${today}`;
            state.sales = JSON.parse(localStorage.getItem(salesKey) || '[]');
        },
        
        setupDailyReset() {
            // Check if we need to reset for a new day
            const lastResetDate = localStorage.getItem('noble_king_last_reset_date');
            const today = new Date().toISOString().split('T')[0];
            
            if (lastResetDate !== today) {
                // New day detected - reset sales and transfers for today
                this.resetForNewDay();
                localStorage.setItem('noble_king_last_reset_date', today);
            }
            
            // Set up interval to check for day changes every minute
            setInterval(() => {
                const currentDate = new Date().toISOString().split('T')[0];
                const storedDate = localStorage.getItem('noble_king_last_reset_date');
                if (storedDate !== currentDate) {
                    this.resetForNewDay();
                    localStorage.setItem('noble_king_last_reset_date', currentDate);
                }
            }, 60000); // Check every minute
        },
        
        resetForNewDay() {
            const today = new Date().toISOString().split('T')[0];
            
            // Reset sales for today
            state.sales = [];
            const salesKey = `noble_king_sales_${today}`;
            localStorage.setItem(salesKey, JSON.stringify([]));
            
            // Reset transfers for today
            state.transfers = [];
            const transfersKey = `noble_king_transfers_${today}`;
            localStorage.setItem(transfersKey, JSON.stringify([]));
            
            // Update date inputs to today
            const saleDateInput = document.getElementById('sale-date');
            const transferDateInput = document.getElementById('transfer-date');
            if (saleDateInput) saleDateInput.value = today;
            if (transferDateInput) transferDateInput.value = today;
            
            // Update UI
            this.updateSalesTable();
            if (window.TransferManager) {
                TransferManager.updateTransfersTable();
            }
            
            // Show notification
            ProductManager.showToast('New day started! Previous day data has been reset.', 'info');
        },
        
        saveSales() {
            const saleDate = document.getElementById('sale-date')?.value || new Date().toISOString().split('T')[0];
            localStorage.setItem(`noble_king_sales_${saleDate}`, JSON.stringify(state.sales));
        },
        
        setupEventListeners() {
            const salesForm = document.getElementById('sales-form');
            const saleDateInput = document.getElementById('sale-date');
            const salePrevBtn = document.getElementById('sale-prev-day');
            const saleNextBtn = document.getElementById('sale-next-day');
            const exportSalesBtn = document.getElementById('export-sales-pdf-btn');
            
            // Set today's date as default but allow changes
            if (saleDateInput) {
                saleDateInput.value = new Date().toISOString().split('T')[0];
                saleDateInput.title = 'Select any date to view sales history or record new sales';
                
                // Load sales for the selected date
                saleDateInput.addEventListener('change', () => {
                    this.loadSalesForDate(saleDateInput.value);
                });
            }
            
            // Enable previous day navigation
            if (salePrevBtn) {
                salePrevBtn.title = 'Go to previous day';
                salePrevBtn.addEventListener('click', () => {
                    const currentDate = new Date(saleDateInput.value);
                    currentDate.setDate(currentDate.getDate() - 1);
                    saleDateInput.value = currentDate.toISOString().split('T')[0];
                    this.loadSalesForDate(saleDateInput.value);
                });
            }
            
            // Enable next day navigation
            if (saleNextBtn) {
                saleNextBtn.title = 'Go to next day';
                saleNextBtn.addEventListener('click', () => {
                    const currentDate = new Date(saleDateInput.value);
                    currentDate.setDate(currentDate.getDate() + 1);
                    saleDateInput.value = currentDate.toISOString().split('T')[0];
                    this.loadSalesForDate(saleDateInput.value);
                });
            }

            // Export sales for selected date
            if (exportSalesBtn) {
                exportSalesBtn.addEventListener('click', () => {
                    const date = saleDateInput?.value || new Date().toISOString().split('T')[0];
                    const key = `noble_king_sales_${date}`;
                    const sales = JSON.parse(localStorage.getItem(key) || '[]');
                    
                    if (sales.length === 0) {
                        ProductManager.showToast('No sales data to export for this date', 'warning');
                        return;
                    }

                    try {
                    const win = window.open('', '_blank');
                        if (!win) { 
                            ProductManager.showToast('Popup blocked. Allow popups to export.', 'error'); 
                            return; 
                        }

                        // Calculate totals
                        const totalSales = sales.length;
                        const totalRevenue = sales.reduce((sum, s) => sum + (s.totalAmount || s.total || 0), 0);
                        const totalItems = sales.reduce((sum, s) => sum + (s.totalQuantity || s.quantity || 0), 0);

                        // Generate sales rows
                        const rows = sales.map(sale => {
                            if (sale.items && sale.items.length > 0) {
                                // New format: multiple items
                                const itemsText = sale.items.map(item => 
                                    `${item.product} (${item.quantity} × GHS ${item.unitPrice.toFixed(2)})`
                                ).join(', ');
                                return `
                                    <tr>
                                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${sale.time}</td>
                                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">
                                            <div style="font-weight: 500;">${sale.items.length} item(s)</div>
                                            <div style="color: #64748b; font-size: 11px;">${itemsText}</div>
                                        </td>
                                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">${sale.totalQuantity || sale.items.reduce((sum, item) => sum + item.quantity, 0)}</td>
                                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">--</td>
                                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">GHS ${sale.totalAmount.toFixed(2)}</td>
                                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">
                                            ${sale.client ? `
                                                <div style="font-weight: 500;">${sale.client}</div>
                                                ${sale.clientPhone ? `<div style="color: #64748b; font-size: 11px;">${sale.clientPhone}</div>` : ''}
                                                ${sale.outstanding && sale.outstanding > 0 ? `<div style="color: #dc2626; font-size: 11px;">Owes: GHS ${sale.outstanding.toFixed(2)}</div>` : ''}
                                            ` : '<span style="color: #64748b;">Client 1</span>'}
                                        </td>
                                    </tr>
                                `;
                            } else {
                                // Old format: single item
                                return `
                                    <tr>
                                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${sale.time}</td>
                                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${sale.product}</td>
                                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">${sale.quantity}</td>
                                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">GHS ${sale.total.toFixed(2)}</td>
                                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">
                                            ${sale.client ? `
                                                <div style="font-weight: 500;">${sale.client}</div>
                                                ${sale.clientPhone ? `<div style="color: #64748b; font-size: 11px;">${sale.clientPhone}</div>` : ''}
                                                ${sale.outstanding && sale.outstanding > 0 ? `<div style="color: #dc2626; font-size: 11px;">Owes: GHS ${sale.outstanding.toFixed(2)}</div>` : ''}
                                            ` : '<span style="color: #64748b;">Client 1</span>'}
                                        </td>
                                    </tr>
                                `;
                            }
                        }).join('');

                        win.document.write(`
                            <!DOCTYPE html>
                            <html>
                            <head>
                                <meta charset="utf-8">
                                <title>Sales Report ${date} - NOBLE KING ENTERPRISE</title>
                                <style>
                                    @page { margin: 20mm; }
                                    body { 
                                        font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; 
                                        margin: 0; 
                                        padding: 0; 
                                        background: white;
                                        color: #333;
                                        line-height: 1.4;
                                    }
                                    .header { 
                                        text-align: center; 
                                        margin-bottom: 30px; 
                                        padding: 20px 0;
                                        border-bottom: 3px solid #2563eb;
                                    }
                                    .company-name { 
                                        font-size: 28px; 
                                        font-weight: bold; 
                                        color: #2563eb; 
                                        margin-bottom: 5px;
                                        text-transform: uppercase;
                                        letter-spacing: 2px;
                                    }
                                    .company-tagline {
                                        font-size: 14px;
                                        color: #64748b;
                                        margin-bottom: 10px;
                                    }
                                    .report-title { 
                                        font-size: 24px; 
                                        font-weight: bold; 
                                        color: #1e293b; 
                                        margin-top: 20px;
                                    }
                                    .report-date {
                                        font-size: 16px;
                                        color: #64748b;
                                        margin-top: 5px;
                                    }
                                    .summary-section {
                                        display: flex;
                                        justify-content: space-around;
                                        margin: 30px 0;
                                        padding: 20px;
                                        background: #f8fafc;
                                        border-radius: 8px;
                                        border: 1px solid #e5e7eb;
                                    }
                                    .summary-item {
                                        text-align: center;
                                    }
                                    .summary-value {
                                        font-size: 24px;
                                        font-weight: bold;
                                        color: #2563eb;
                                        margin-bottom: 5px;
                                    }
                                    .summary-label {
                                        font-size: 14px;
                                        color: #64748b;
                                        font-weight: 600;
                                    }
                                    table { 
                                        width: 100%; 
                                        border-collapse: collapse; 
                                        margin-bottom: 30px;
                                        box-shadow: 0 1px 3px rgba(0,0,0,0.1);
                                    }
                                    th { 
                                        background: #2563eb; 
                                        color: white; 
                                        padding: 12px 8px; 
                                        text-align: left; 
                                        font-weight: 600;
                                        font-size: 14px;
                                    }
                                    td { 
                                        padding: 8px; 
                                        border-bottom: 1px solid #e5e7eb; 
                                        font-size: 14px;
                                    }
                                    .footer { 
                                        margin-top: 40px; 
                                        text-align: center; 
                                        font-size: 12px; 
                                        color: #64748b;
                                        border-top: 1px solid #e5e7eb;
                                        padding-top: 20px;
                                    }
                                    @media print {
                                        body { margin: 0; }
                                        .no-print { display: none; }
                                    }
                                </style>
                            </head>
                            <body>
                                <div class="header">
                                    <div class="company-name">NOBLE KING ENTERPRISE</div>
                                    <div class="company-tagline">Quality Products • Trusted Service • Excellence in Business</div>
                                    <div class="report-title">SALES REPORT</div>
                                    <div class="report-date">${new Date(date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</div>
                                </div>

                                <div class="summary-section">
                                    <div class="summary-item">
                                        <div class="summary-value">${totalSales}</div>
                                        <div class="summary-label">Total Sales</div>
                                    </div>
                                    <div class="summary-item">
                                        <div class="summary-value">${totalItems}</div>
                                        <div class="summary-label">Items Sold</div>
                                    </div>
                                    <div class="summary-item">
                                        <div class="summary-value">GHS ${totalRevenue.toFixed(2)}</div>
                                        <div class="summary-label">Total Revenue</div>
                                    </div>
                                </div>

                                <table>
                                    <thead>
                                        <tr>
                                            <th>Time</th>
                                            <th>Product</th>
                                            <th style="text-align: right;">Quantity</th>
                                            <th style="text-align: right;">Total</th>
                                            <th>Client</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${rows}
                                    </tbody>
                                </table>

                                <div class="footer">
                                    <p>Generated on ${new Date().toLocaleString()}</p>
                                    <p>NOBLE KING ENTERPRISE - Your Trusted Business Partner</p>
                                    <p>For inquiries, contact us at your registered business address</p>
                                </div>
                            </body>
                            </html>
                        `);

                    win.document.close();
                    win.focus();
                    setTimeout(() => { win.print(); win.close(); }, 300);
                        ProductManager.showToast('Sales report exported successfully!', 'success');
                    } catch (err) {
                        console.error('Error exporting sales:', err);
                        ProductManager.showToast('Failed to export sales report', 'error');
                    }
                });
            }
            
            // Form submission
            if (salesForm) {
                salesForm.addEventListener('submit', (e) => {
                    e.preventDefault();
                    this.addToCart();
                });
            }
            
            // Handle payment option changes
            const paymentFull = document.getElementById('payment-full');
            const paymentPartial = document.getElementById('payment-partial');
            const amountPaidInput = document.getElementById('sale-amount-paid');
            
            if (paymentFull && paymentPartial && amountPaidInput) {
                paymentFull.addEventListener('change', () => {
                    if (paymentFull.checked) {
                        this.updateAmountPaid();
                    }
                });
                
                paymentPartial.addEventListener('change', () => {
                    if (paymentPartial.checked) {
                        amountPaidInput.value = '';
                        amountPaidInput.focus();
                    }
                });
            }
            
            // Shopping cart event listeners
            const addToCartBtn = document.getElementById('add-to-cart-btn');
            const clearCartBtn = document.getElementById('clear-cart-btn');
            const recordSaleBtn = document.getElementById('record-sale-btn');
            
            if (addToCartBtn) {
                addToCartBtn.addEventListener('click', () => this.addToCart());
            }
            
            if (clearCartBtn) {
                clearCartBtn.addEventListener('click', () => this.clearCart());
            }

            if (recordSaleBtn) {
                recordSaleBtn.addEventListener('click', () => this.recordSale());
            }
            
            // Event delegation for print invoice buttons — now prints a combined receipt for the customer for that day
            document.addEventListener('click', (e) => {
                const printBtn = e.target.closest('.print-invoice-btn');
                if (printBtn) {
                    e.preventDefault();
                    const saleId = printBtn.getAttribute('data-sale-id');
                    if (saleId) {
                        this.printCustomerReceiptForSale(saleId);
                    }
                }
            });
        },
        
        loadSalesForDate(date) {
            const salesKey = `noble_king_sales_${date}`;
            state.sales = JSON.parse(localStorage.getItem(salesKey) || '[]');
            this.updateSalesTable();
            
            // Show notification if no sales found for the selected date
            if (state.sales.length === 0) {
                ProductManager.showToast(`No sales found for ${date}`, 'info');
            }
        },
        
        setupAutocomplete() {
            const saleModelInput = document.getElementById('sale-model-input');
            const saleModelSuggestions = document.getElementById('sale-model-suggestions');
            
            if (saleModelInput && saleModelSuggestions) {
                let highlightedIndex = -1;
                
                saleModelInput.addEventListener('input', (e) => {
                    const query = e.target.value.trim().toLowerCase();
                    
                    if (query.length < 1) {
                        saleModelSuggestions.hidden = true;
                        document.getElementById('sale-product-info').innerHTML = '';
                        return;
                    }
                    
                    // Search for models that match the query
                    const suggestions = state.products
                        .filter(product => {
                            const modelName = (product.model || '').toLowerCase();
                            const productName = product.name.toLowerCase();
                            // More flexible search - check if query matches model name or product name
                            return (modelName.includes(query) || productName.includes(query)) && 
                                   product.shopStock > 0;
                        })
                        .sort((a, b) => {
                            // Prioritize exact model matches first
                            const aModelMatch = (a.model || '').toLowerCase().includes(query);
                            const bModelMatch = (b.model || '').toLowerCase().includes(query);
                            if (aModelMatch && !bModelMatch) return -1;
                            if (!aModelMatch && bModelMatch) return 1;
                            
                            // Then prioritize product name matches
                            const aNameMatch = a.name.toLowerCase().includes(query);
                            const bNameMatch = b.name.toLowerCase().includes(query);
                            if (aNameMatch && !bNameMatch) return -1;
                            if (!aNameMatch && bNameMatch) return 1;
                            
                            return 0;
                        })
                        .slice(0, 8);
                    
                    if (suggestions.length === 0) {
                        saleModelSuggestions.hidden = true;
                        
                        // Debug: Show available products for troubleshooting
                        const availableProducts = state.products.filter(p => p.shopStock > 0);
                        const debugInfo = availableProducts.slice(0, 5).map(p => 
                            `${p.name} (${p.model || 'No Model'})`
                        ).join(', ');
                        
                        // Show "No products found" message with debug info
                        document.getElementById('sale-product-info').innerHTML = `
                            <div class="product-info-card" style="background: #fef2f2; border: 1px solid #fecaca;">
                                <div class="product-info-header">
                                    <h4 style="color: #dc2626;">No Products Found</h4>
                                </div>
                                <div class="product-info-details">
                                    <div class="info-item">
                                        <span class="info-label">Search Query:</span>
                                        <span class="info-value">"${query}"</span>
                                    </div>
                                    <div class="info-item">
                                        <span class="info-label">Available Products:</span>
                                        <span class="info-value">${debugInfo}${availableProducts.length > 5 ? '...' : ''}</span>
                                    </div>
                                    <div class="info-item">
                                        <span class="info-label">Suggestion:</span>
                                        <span class="info-value">Try searching by product name or model name</span>
                                    </div>
                                </div>
                            </div>
                        `;
                        return;
                    }
                    
                    const suggestionsHTML = suggestions.map((product, index) => {
                        const modelName = product.model || 'No Model';
                        const highlightedModel = modelName.replace(
                            new RegExp(`(${query})`, 'gi'),
                            '<strong>$1</strong>'
                        );
                        return `<div class="suggestion-item" data-index="${index}" 
                                 data-product-id="${product.id}"
                                 data-product-name="${product.name}"
                                 data-model="${modelName}"
                                 data-price="${product.price}" 
                                 data-stock="${product.shopStock}">
                            <div class="suggestion-name">${highlightedModel}</div>
                            <div class="suggestion-details">
                                <span class="suggestion-product">${product.name}</span>
                                <span class="suggestion-price">GHS ${product.price.toFixed(2)}</span>
                                <span class="suggestion-stock">${product.shopStock} left</span>
                            </div>
                        </div>`;
                    }).join('');
                    
                    saleModelSuggestions.innerHTML = suggestionsHTML;
                    saleModelSuggestions.hidden = false;
                    highlightedIndex = -1;
                    
                    // Show preview of first suggestion
                    if (suggestions.length > 0) {
                        const firstProduct = suggestions[0];
                        document.getElementById('sale-product-info').innerHTML = `
                            <div class="product-info-card" style="background: #f0f9ff; border: 1px solid #bae6fd;">
                                <div class="product-info-header">
                                    <h4 style="color: #0369a1;">Preview: ${firstProduct.name}</h4>
                                    <span class="model-badge" style="background: #dbeafe; color: #1e40af;">${firstProduct.model || 'No Model'}</span>
                                </div>
                                <div class="product-info-details">
                                    <div class="info-item">
                                        <span class="info-label">Price:</span>
                                        <span class="info-value">GHS ${firstProduct.price.toFixed(2)}</span>
                                    </div>
                                    <div class="info-item">
                                        <span class="info-label">Available Stock:</span>
                                        <span class="info-value">${firstProduct.shopStock} left</span>
                                    </div>
                                    <div class="info-item">
                                        <span class="info-label">Status:</span>
                                        <span class="info-value" style="color: ${firstProduct.shopStock > 0 ? '#16a34a' : '#dc2626'};">${firstProduct.shopStock > 0 ? 'In Stock' : 'Out of Stock'}</span>
                                    </div>
                                </div>
                            </div>
                        `;
                    }
                    
                    // Add click listeners
                    saleModelSuggestions.querySelectorAll('.suggestion-item').forEach(item => {
                        item.addEventListener('click', () => {
                            this.selectModelFromSuggestion(item);
                        });
                    });
                });
                
                // Keyboard navigation
                saleModelInput.addEventListener('keydown', (e) => {
                    const items = saleModelSuggestions.querySelectorAll('.suggestion-item');
                    
                    if (e.key === 'ArrowDown') {
      e.preventDefault(); 
                        highlightedIndex = Math.min(highlightedIndex + 1, items.length - 1);
                        this.updateHighlight(items, highlightedIndex);
                    } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        highlightedIndex = Math.max(highlightedIndex - 1, -1);
                        this.updateHighlight(items, highlightedIndex);
                    } else if (e.key === 'Enter' && highlightedIndex >= 0) {
                        e.preventDefault();
                        const selectedItem = items[highlightedIndex];
                        if (selectedItem) {
                            this.selectModelFromSuggestion(selectedItem);
                        }
                    } else if (e.key === 'Escape') {
                        saleModelSuggestions.hidden = true;
                        highlightedIndex = -1;
                    }
                });
                
                // Close suggestions when clicking outside
                document.addEventListener('click', (e) => {
                    if (!saleModelInput.contains(e.target) && !saleModelSuggestions.contains(e.target)) {
                        saleModelSuggestions.hidden = true;
                    }
                });
            }
        },
        
        updateHighlight(items, index) {
            items.forEach((item, i) => {
                if (i === index) {
                    item.classList.add('highlighted');
                } else {
                    item.classList.remove('highlighted');
                }
            });
        },
        
        selectModelFromSuggestion(suggestionItem) {
            const saleModelInput = document.getElementById('sale-model-input');
            const saleModelSuggestions = document.getElementById('sale-model-suggestions');
            const productInfo = document.getElementById('sale-product-info');
            
            // Get data from the suggestion
            const productId = suggestionItem.dataset.productId;
            const productName = suggestionItem.dataset.productName;
            const modelName = suggestionItem.dataset.model;
            const price = parseFloat(suggestionItem.dataset.price);
            const stock = parseInt(suggestionItem.dataset.stock);
            
            // Fill the input with the model name
            saleModelInput.value = modelName;
            saleModelSuggestions.hidden = true;
            
            // Store the selected product data for later use
            saleModelInput.dataset.selectedProductId = productId;
            saleModelInput.dataset.selectedProductName = productName;
            saleModelInput.dataset.selectedModel = modelName;
            saleModelInput.dataset.selectedPrice = price;
            saleModelInput.dataset.selectedStock = stock;
            
            // Display product information
            productInfo.innerHTML = `
                <div class="product-info-card">
                    <div class="product-info-header">
                        <h4>${productName}</h4>
                        <span class="model-badge">${modelName}</span>
                    </div>
                    <div class="product-info-details">
                        <div class="info-item">
                            <span class="info-label">Price:</span>
                            <span class="info-value">GHS ${price.toFixed(2)}</span>
                        </div>
                        <div class="info-item">
                            <span class="info-label">Available Stock:</span>
                            <span class="info-value">${stock} left</span>
                        </div>
                    </div>
                </div>
            `;
            
            // Focus on quantity input
            document.getElementById('sale-quantity').focus();
        },
        
        updateProductInfo(productName, price, stock) {
            const productInfo = document.getElementById('sale-product-info');
            const modelGroup = document.getElementById('sale-model-group');
            const modelSelect = document.getElementById('sale-model');
            
            // Find all products with this name
            const productsWithSameName = state.products.filter(p => p.name === productName);
            
            if (productInfo) {
                productInfo.innerHTML = `
                    <div class="product-details">
                        <span class="product-price">Price: GHS ${price.toFixed(2)}</span>
                        <span class="product-stock">Available: ${stock} units</span>
                    </div>
                `;
            }
            
            // Show/hide model selection based on number of models
            if (productsWithSameName.length > 1) {
                // Multiple models available - show model selection
                modelGroup.style.display = 'block';
                
                // Clear existing options
                modelSelect.innerHTML = '<option value="">Select a model...</option>';
                
                // Add model options
                productsWithSameName.forEach(product => {
                    const option = document.createElement('option');
                    option.value = product.id;
                    option.textContent = `${product.model || 'No Model'} - Shop: ${product.shopStock}, Warehouse: ${product.warehouseStock}`;
                    option.dataset.price = product.price;
                    option.dataset.stock = product.shopStock;
                    modelSelect.appendChild(option);
                });
                
                // Add change listener for model selection
                modelSelect.addEventListener('change', (e) => {
                    const selectedOption = e.target.selectedOptions[0];
                    if (selectedOption && selectedOption.value) {
                        const selectedPrice = parseFloat(selectedOption.dataset.price);
                        const selectedStock = parseInt(selectedOption.dataset.stock);
                        
                        // Update product info with selected model details
                        if (productInfo) {
                            productInfo.innerHTML = `
                                <div class="product-details">
                                    <span class="product-price">Price: GHS ${selectedPrice.toFixed(2)}</span>
                                    <span class="product-stock">Available: ${selectedStock} units</span>
                                    <span class="product-model">Model: ${selectedOption.textContent.split(' - ')[0]}</span>
                                </div>
                            `;
                        }
                    }
                });
            } else {
                // Single model - hide model selection
                modelGroup.style.display = 'none';
                modelSelect.innerHTML = '<option value="">Select a model...</option>';
            }
        },
        
        updateAmountPaid() {
            // Calculate total from cart items
            const totalAmount = this.cart.reduce((sum, item) => sum + item.total, 0);
            document.getElementById('sale-amount-paid').value = totalAmount.toFixed(2);
        },
        
        addToCart() {
            const saleModelInput = document.getElementById('sale-model-input');
            const quantity = parseInt(document.getElementById('sale-quantity').value);
            
            // Get product data from the model input's dataset
            const productId = saleModelInput.dataset.selectedProductId;
            const productName = saleModelInput.dataset.selectedProductName;
            const modelName = saleModelInput.dataset.selectedModel;
            const price = parseFloat(saleModelInput.dataset.selectedPrice);
            const stock = parseInt(saleModelInput.dataset.selectedStock);
            
            if (!productName || !quantity) {
                ProductManager.showToast('Please select a product model and enter quantity', 'error');
                return;
            }
            
            // Debug: log selected dataset to help diagnose lookup issues
            console.debug('SalesManager.addToCart - selected dataset', { productId, productName, modelName, price, stock });

            // Find the product
            const product = state.products.find(p => String(p.id) === String(productId));
            if (!product) {
                ProductManager.showToast('Product not found!', 'error');
        return; 
      }
      
            // Check stock availability
            if (product.shopStock < quantity) {
                ProductManager.showToast(`Insufficient stock! Only ${product.shopStock} available.`, 'error');
                return;
            }
            
            // Create unique identifier for cart item
            const cartItemKey = `${productName}-${product.id}`;
            
            // Check if item already exists in cart
            const existingItemIndex = this.cart.findIndex(item => item.cartKey === cartItemKey);
            
            if (existingItemIndex !== -1) {
                // Update existing item
                this.cart[existingItemIndex].quantity += quantity;
                this.cart[existingItemIndex].total = this.cart[existingItemIndex].quantity * price;
            } else {
                // Add new item to cart
                const cartItem = {
                    id: Date.now(),
                    cartKey: cartItemKey,
                    product: productName,
                    productModel: modelName,
                    quantity: quantity,
                    unitPrice: price,
                    total: quantity * price,
                    productId: product.id
                };
                this.cart.push(cartItem);
            }
            
            this.updateCartDisplay();
            this.clearForm();
            ProductManager.showToast('Item added to list!', 'success');
        },
        
        removeFromCart(itemId) {
            this.cart = this.cart.filter(item => item.id !== itemId);
            this.updateCartDisplay();
            ProductManager.showToast('Item removed from cart', 'info');
        },
        
        clearCart() {
            this.cart = [];
            this.updateCartDisplay();
            ProductManager.showToast('Cart cleared', 'info');
        },
        
        updateCartDisplay() {
            const cartSection = document.getElementById('shopping-cart-section');
            const cartItems = document.getElementById('cart-items');
            const cartTotal = document.getElementById('cart-total-amount');
            const addToCartBtn = document.getElementById('add-to-cart-btn');
            const clearCartBtn = document.getElementById('clear-cart-btn');
            const recordSaleBtn = document.getElementById('record-sale-btn');

            if (this.cart.length === 0) {
                cartSection.style.display = 'none';
                clearCartBtn.style.display = 'none';
                recordSaleBtn.style.display = 'none';
                addToCartBtn.textContent = 'Add to List';
            } else {
                cartSection.style.display = 'block';
                clearCartBtn.style.display = 'inline-flex';
                recordSaleBtn.style.display = 'inline-flex';
                addToCartBtn.textContent = 'Add to List';

                // Calculate total
                const total = this.cart.reduce((sum, item) => sum + item.total, 0);
                cartTotal.textContent = `GHS ${total.toFixed(2)}`;

                // Display cart items
                cartItems.innerHTML = this.cart.map(item => `
                    <div class="cart-item">
                        <div class="cart-item-info">
                            <div class="cart-item-name">${item.product}${item.productModel && item.productModel !== 'No Model' ? ` (${item.productModel})` : ''}</div>
                            <div class="cart-item-details">
                                <span class="cart-item-quantity">Qty: ${item.quantity}</span>
                                <span class="cart-item-price">Price: GHS ${item.unitPrice.toFixed(2)}</span>
                                <span class="cart-item-total">Total: GHS ${item.total.toFixed(2)}</span>
                            </div>
                        </div>
                        <div class="cart-item-actions">
                            <button class="cart-item-remove" onclick="SalesManager.removeFromCart(${item.id})">
                                Remove
                            </button>
                        </div>
                    </div>
                `).join('');
            }
        },
        
        clearForm() {
            const saleModelInput = document.getElementById('sale-model-input');
            const saleModelSuggestions = document.getElementById('sale-model-suggestions');
            
            // Clear model input and its data
            saleModelInput.value = '';
            saleModelInput.dataset.selectedProductId = '';
            saleModelInput.dataset.selectedProductName = '';
            saleModelInput.dataset.selectedModel = '';
            saleModelInput.dataset.selectedPrice = '';
            saleModelInput.dataset.selectedStock = '';
            saleModelSuggestions.hidden = true;
            
            // Clear other form fields
            document.getElementById('sale-quantity').value = '';
            document.getElementById('sale-client').value = '';
            document.getElementById('sale-client-phone').value = '';
            document.getElementById('sale-amount-paid').value = '';
            document.getElementById('payment-full').checked = true;
            
            // Clear product info
            const productInfo = document.getElementById('sale-product-info');
            if (productInfo) productInfo.innerHTML = '';
        },
        
        addClientNumber(clientName) {
            // Get existing client numbers from localStorage
            const clientNumbers = JSON.parse(localStorage.getItem('noble_king_client_numbers') || '{}');
            
            // Check if client already has a number
            if (clientNumbers[clientName]) {
                return `${clientName} (#${clientNumbers[clientName]})`;
            }
            
            // Generate new client number
            const nextNumber = Object.keys(clientNumbers).length + 1;
            clientNumbers[clientName] = nextNumber;
            localStorage.setItem('noble_king_client_numbers', JSON.stringify(clientNumbers));
            
            return `${clientName} (#${nextNumber})`;
        },
        
        recordSale() {
            if (this.cart.length === 0) {
                ProductManager.showToast('No items to record!', 'error');
                return;
            }
            
            const form = document.getElementById('sales-form');
            const formData = new FormData(form);
            
            // Get client name and add numbering
            let clientName = (formData.get('saleClient') || '').toString().trim();
            const clientPhone = (formData.get('saleClientPhone') || '').toString().trim();
            
            // Auto-generate client name if none provided
            if (!clientName && !clientPhone) {
                // Get today's date for daily client numbering
                const today = new Date().toISOString().split('T')[0];
                const clientNumbersKey = `noble_king_client_numbers_${today}`;
                const clientNumbers = JSON.parse(localStorage.getItem(clientNumbersKey) || '{}');
                const nextNumber = Object.keys(clientNumbers).length + 1;
                clientName = `Client ${nextNumber}`;
                clientNumbers[clientName] = nextNumber;
                localStorage.setItem(clientNumbersKey, JSON.stringify(clientNumbers));
            } else if (clientName) {
                clientName = this.addClientNumber(clientName);
            } else if (clientPhone) {
                // If only phone number provided, generate client name
                const today = new Date().toISOString().split('T')[0];
                const clientNumbersKey = `noble_king_client_numbers_${today}`;
                const clientNumbers = JSON.parse(localStorage.getItem(clientNumbersKey) || '{}');
                const nextNumber = Object.keys(clientNumbers).length + 1;
                clientName = `Client ${nextNumber}`;
                clientNumbers[clientName] = nextNumber;
                localStorage.setItem(clientNumbersKey, JSON.stringify(clientNumbers));
            }
            
            // Get payment status and calculate amounts
            const paymentStatus = formData.get('paymentStatus') || 'full';
            const cartTotal = this.cart.reduce((sum, item) => sum + item.total, 0);
            const amountPaid = paymentStatus === 'full' ? cartTotal : parseFloat(formData.get('saleAmountPaid') || '0');
            
            // Create one sale record with all items grouped together
            const itemsList = this.cart.map(item => ({
                product: item.product, productId: item.productId,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                total: item.total
            }));
            
            const saleData = {
                date: formData.get('saleDate'),
                time: new Date().toLocaleTimeString(),
                client: clientName,
                clientPhone: clientPhone,
                items: itemsList,
                totalQuantity: this.cart.reduce((sum, item) => sum + item.quantity, 0),
                totalAmount: cartTotal,
                amountPaid: amountPaid,
                paymentStatus: paymentStatus,
                outstanding: cartTotal - amountPaid,
                user: state.currentUser?.username || 'Unknown'
            };
            
            // Process the grouped sale
            let allSalesSuccessful = true;
            
            // Check stock availability for all items
            for (const item of saleData.items) {
                // Robust product lookup: try id (strict), name+model combos, fallback to model or name contains
                let product = null;
                const itemId = item.productId;
                const itemName = (item.product || '').toString().trim();
                const itemModel = (item.productModel || '').toString().trim();

                // 1) Try id match (coerce both sides to string to be safe)
                if (itemId !== undefined && itemId !== null && String(itemId) !== '') {
                    product = state.products.find(p => String(p.id) === String(itemId) || p.id == itemId);
                }

                // 2) Try exact name + model match
                if (!product && itemName && itemModel) {
                    product = state.products.find(p => (p.name || '').toLowerCase() === itemName.toLowerCase() && (p.model || '').toLowerCase() === itemModel.toLowerCase());
                }

                // 3) Try exact name match (case-insensitive)
                if (!product && itemName) {
                    product = state.products.find(p => (p.name || '').toLowerCase() === itemName.toLowerCase());
                }

                // 4) Try exact model match (case-insensitive)
                if (!product && itemModel) {
                    product = state.products.find(p => (p.model || '').toLowerCase() === itemModel.toLowerCase());
                }

                // 5) Fallback: try includes (helps with slight variations)
                if (!product && itemName) {
                    product = state.products.find(p => (p.name || '').toLowerCase().includes(itemName.toLowerCase()) || (p.model || '').toLowerCase().includes(itemName.toLowerCase()));
                }

                if (!product) {
                    // Helpful debug info in console for developers
                    console.debug('SalesManager.recordSale: failed to resolve product for cart item', item, 'first products sample', state.products.slice(0,6));
                    ProductManager.showToast(`Product "${item.product}${item.productModel ? ' ('+item.productModel+')' : ''}" not found — please select a model from the suggestions`, 'error');
                    allSalesSuccessful = false;
                    break;
                }

                if (product.shopStock < item.quantity) {
                    ProductManager.showToast(`Insufficient stock for ${item.product}! Only ${product.shopStock} available.`, 'error');
                    allSalesSuccessful = false;
                    break;
                }
            }
            
            if (allSalesSuccessful) {
                // Update stock for all products
                for (const item of saleData.items) {
                    const product = state.products.find(p => p.id == item.productId) || state.products.find(p => p.name.toLowerCase() === (item.product || '').toLowerCase());
                    product.shopStock -= item.quantity;
            product.lastUpdated = new Date().toISOString();
                }
                
                // Create the sale record
                const saleRecord = {
                    id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
                    ...saleData
                };
            
                // Save updated products
                ProductManager.saveProducts();
                
                // Add the sale to today's sales
                const salesForDateKey = `noble_king_sales_${formData.get('saleDate')}`;
            const salesForDate = JSON.parse(localStorage.getItem(salesForDateKey) || '[]');
            salesForDate.push(saleRecord);
            localStorage.setItem(salesForDateKey, JSON.stringify(salesForDate));

            // If the recorded sale was for the currently viewed date, update the state
                if (formData.get('saleDate') === document.getElementById('sale-date').value) {
                state.sales = salesForDate;
            }
            
            // Update UI
            this.updateSalesTable();
            ProductManager.updateProductsTable();

            // Refresh dashboard if visible
            if (window.DashboardManager) {
                DashboardManager.createCharts();
            }
            
                // Show success message
                const itemCount = this.cart.length;
                const totalAmount = this.cart.reduce((sum, item) => sum + item.total, 0);
                const successMessage = clientName ? 
                    `Sale recorded for ${clientName}! ${itemCount} items totaling GHS ${totalAmount.toFixed(2)}` : 
                    `Sale recorded! ${itemCount} items totaling GHS ${totalAmount.toFixed(2)}`;
                ProductManager.showToast(successMessage, 'success');
                
                // Clear cart and form
                this.cart = [];
                this.updateCartDisplay();
            form.reset();
            document.getElementById('sale-date').value = new Date().toISOString().split('T')[0];
                document.getElementById('payment-full').checked = true;
            document.getElementById('sale-product-info').innerHTML = '';
                // Auto-open the invoice/receipt for printing for the sale just recorded
                try {
                    // Use a slight delay to ensure the UI updates and state.sales is refreshed
                    setTimeout(() => {
                        this.printInvoice(saleRecord.id);
                    }, 250);
                } catch (err) {
                    console.error('Failed to auto-open invoice:', err);
                }
            }
        },
        
        updateSalesTable(sortBy = 'time', sortDir = 'desc') {
            const tbody = document.getElementById('sales-table-body');
            const summary = document.getElementById('sales-summary');
            
            if (!tbody || !summary) return;

            if (state.sales.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" class="text-center">No sales recorded for this date</td></tr>';
                summary.innerHTML = 'No sales data available';
        return;
      }
      
            // Sort sales by time (newest first)
            const sortedSales = [...state.sales].sort((a, b) => {
                let valA = a[sortBy];
                let valB = b[sortBy];

                if (sortBy === 'time') {
                    valA = new Date(`1970/01/01 ${a.time}`);
                    valB = new Date(`1970/01/01 ${b.time}`);
                }

                if (valA < valB) return sortDir === 'asc' ? -1 : 1;
                if (valA > valB) return sortDir === 'asc' ? 1 : -1;
                return 0;
            });
            
            tbody.innerHTML = sortedSales.map(sale => {
                // Handle both old format (single product) and new format (multiple items)
                if (sale.items && sale.items.length > 0) {
                    // New format: grouped items
                    const itemsText = sale.items.map(item => 
                        `${item.product} (${item.quantity} × GHS ${item.unitPrice.toFixed(2)})`
                    ).join(', ');
                    
                    return `
                <tr>
                    <td>${sale.time}</td>
                    <td>
                                <div style="font-weight: 500;">${sale.items.length} item(s)</div>
                                <div style="color: var(--text-secondary); font-size: 12px;">${itemsText}</div>
                    </td>
                            <td class="text-right">${sale.totalQuantity || sale.items.reduce((sum, item) => sum + item.quantity, 0)}</td>
                            <td class="text-right">GHS ${sale.totalAmount.toFixed(2)}</td>
                            <td>
                                ${sale.client ? `
                                    <div style="font-weight: 500;">${sale.client}</div>
                                    ${sale.clientPhone ? `<div style="color: var(--text-secondary); font-size: 12px;">${sale.clientPhone}</div>` : ''}
                                    ${sale.outstanding && sale.outstanding > 0 ? `<div style="color: var(--error); font-size: 12px;">Owes: GHS ${sale.outstanding.toFixed(2)}</div>` : ''}
                                ` : '<span style="color: var(--text-secondary);">Client 1</span>'}
                            </td>
                            <td class="no-print">
                                <div class="flex gap-2">
                                    <button class="btn btn-sm btn-primary print-invoice-btn" data-sale-id="${sale.id}" title="Print Invoice">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <path d="M6 9V2C6 1.44772 6.44772 1 7 1H17C17.5523 1 18 1.44772 18 2V9M6 9H4C3.44772 9 3 9.44772 3 10V18C3 18.5523 3.44772 19 4 19H6M6 9H18M18 9H20C20.5523 9 21 9.44772 21 10V18C21 18.5523 20.5523 19 20 19H18M6 13H18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                        </svg>
                                    </button>
                                    <button class="btn btn-sm btn-danger" onclick="SalesManager.deleteSale('${sale.id}')" title="Delete sale">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <polyline points="3,6 5,6 21,6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                            <path d="M8 6V4C8 3.46957 8.21071 2.96086 8.58579 2.58579C8.96086 2.21071 9.46957 2 10 2H14C14.5304 2 15.0391 2.21071 15.4142 2.58579C15.7893 2.96086 16 3.46957 16 4V6M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6H19Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                            <line x1="10" y1="11" x2="10" y2="17" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                            <line x1="14" y1="11" x2="14" y2="17" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                        </svg>
                                    </button>
                                </div>
                            </td>
                        </tr>
                    `;
                } else {
                    // Old format: single product (for backward compatibility)
                    return `
                        <tr>
                            <td>${sale.time}</td>
                            <td>${sale.product}</td>
                    <td class="text-right">${sale.quantity}</td>
                    <td class="text-right">GHS ${sale.total.toFixed(2)}</td>
                            <td>
                                ${sale.client ? `
                                    <div style="font-weight: 500;">${sale.client}</div>
                                    ${sale.clientPhone ? `<div style="color: var(--text-secondary); font-size: 12px;">${sale.clientPhone}</div>` : ''}
                                    ${sale.outstanding && sale.outstanding > 0 ? `<div style="color: var(--error); font-size: 12px;">Owes: GHS ${sale.outstanding.toFixed(2)}</div>` : ''}
                                ` : '<span style="color: var(--text-secondary);">Client 1</span>'}
                            </td>
                    <td class="no-print">
                        <div class="flex gap-2">
                            <button class="btn btn-sm btn-primary print-invoice-btn" data-sale-id="${sale.id}" title="Print Invoice">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M6 9V2C6 1.44772 6.44772 1 7 1H17C17.5523 1 18 1.44772 18 2V9M6 9H4C3.44772 9 3 9.44772 3 10V18C3 18.5523 3.44772 19 4 19H6M6 9H18M18 9H20C20.5523 9 21 9.44772 21 10V18C21 18.5523 20.5523 19 20 19H18M6 13H18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                </svg>
                            </button>
                        <button class="btn btn-sm btn-danger" onclick="SalesManager.deleteSale('${sale.id}')" title="Delete sale">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <polyline points="3,6 5,6 21,6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                <path d="M8 6V4C8 3.46957 8.21071 2.96086 8.58579 2.58579C8.96086 2.21071 9.46957 2 10 2H14C14.5304 2 15.0391 2.21071 15.4142 2.58579C15.7893 2.96086 16 3.46957 16 4V6M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6H19Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                <line x1="10" y1="11" x2="10" y2="17" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                <line x1="14" y1="11" x2="14" y2="17" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                        </button>
                        </div>
                    </td>
                </tr>
                    `;
                }
            }).join('');
            
            // Calculate summary
            const totalSales = state.sales.reduce((sum, sale) => {
                return sum + (sale.totalAmount || sale.total || 0);
            }, 0);
            const totalItems = state.sales.reduce((sum, sale) => {
                return sum + (sale.totalQuantity || sale.quantity || 0);
            }, 0);
            const totalOutstanding = state.sales.reduce((sum, sale) => sum + (sale.outstanding || 0), 0);
            summary.innerHTML = `Total Sales: GHS ${totalSales.toFixed(2)} | Items Sold: ${totalItems} | Outstanding: GHS ${totalOutstanding.toFixed(2)}`;
        },
        
        deleteSale(saleId) {
            const sale = state.sales.find(s => s.id === saleId);
            if (!sale) return;
            
            if (confirm(`Delete sale of ${sale.quantity} ${sale.product}?`)) {
                // Restore stock
                const product = state.products.find(p => p.name === sale.product);
                if (product) {
                    product.shopStock += sale.quantity;
                    product.lastUpdated = new Date().toISOString();
                    ProductManager.saveProducts();
                    ProductManager.updateProductsTable();
                }
                
                // Remove sale
                const saleIndex = state.sales.findIndex(s => s.id === saleId);
                if (saleIndex !== -1) {
                    state.sales.splice(saleIndex, 1);
                    this.saveSales();
                    this.updateSalesTable();
                    
                    // Refresh dashboard if visible
                    if (window.DashboardManager) {
                        DashboardManager.createCharts();
                    }
                    ProductManager.showToast('Sale deleted and stock restored!', 'success');
                }
            }
        }
    };
    
    // ===== TRANSFER MANAGER =====
    const TransferManager = {
        init() {
            this.loadTransfers();
            this.setupEventListeners();
            this.setupAutocomplete();
            this.updateTransfersTable();
        },
        
        loadTransfers() {
            const today = new Date().toISOString().split('T')[0];
            const transfersKey = `noble_king_transfers_${today}`;
            state.transfers = JSON.parse(localStorage.getItem(transfersKey) || '[]');
        },
        
        saveTransfers() {
            const today = new Date().toISOString().split('T')[0];
            const transfersKey = `noble_king_transfers_${today}`;
            localStorage.setItem(transfersKey, JSON.stringify(state.transfers));
        },
        
        setupEventListeners() {
            const transferForm = document.getElementById('transfer-form');
            const transferDateInput = document.getElementById('transfer-date');
            const transferPrevBtn = document.getElementById('transfer-prev-day');
            const transferNextBtn = document.getElementById('transfer-next-day');
            const exportTransferBtn = document.getElementById('export-transfer-pdf-btn');
            
            // Set today's date as default but allow changes
            if (transferDateInput) {
                transferDateInput.value = new Date().toISOString().split('T')[0];
                transferDateInput.title = 'Select any date to view transfer history or record new transfers';
                
                // Load transfers for the selected date
                transferDateInput.addEventListener('change', () => {
                    this.loadTransfersForDate(transferDateInput.value);
                });
            }
            
            // Enable previous day navigation
            if (transferPrevBtn) {
                transferPrevBtn.title = 'Go to previous day';
                transferPrevBtn.addEventListener('click', () => {
                    const currentDate = new Date(transferDateInput.value);
                    currentDate.setDate(currentDate.getDate() - 1);
                    transferDateInput.value = currentDate.toISOString().split('T')[0];
                    this.loadTransfersForDate(transferDateInput.value);
                });
            }
            
            // Enable next day navigation
            if (transferNextBtn) {
                transferNextBtn.title = 'Go to next day';
                transferNextBtn.addEventListener('click', () => {
                    const currentDate = new Date(transferDateInput.value);
                    currentDate.setDate(currentDate.getDate() + 1);
                    transferDateInput.value = currentDate.toISOString().split('T')[0];
                    this.loadTransfersForDate(transferDateInput.value);
                });
            }

            // Export transfers for selected date
            if (exportTransferBtn) {
                exportTransferBtn.addEventListener('click', () => {
                    const date = transferDateInput?.value || new Date().toISOString().split('T')[0];
                    const key = `noble_king_transfers_${date}`;
                    const transfers = JSON.parse(localStorage.getItem(key) || '[]');
                    
                    // Calculate summary
                    const totalTransfers = transfers.length;
                    const totalQuantity = transfers.reduce((sum, t) => sum + t.quantity, 0);
                    
                    const rows = transfers.map(t => `
                        <tr>
                            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${t.time}</td>
                            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${t.product}</td>
                            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">${t.quantity}</td>
                        </tr>
                    `).join('');
                    
                    const win = window.open('', '_blank');
                    if (!win) { ProductManager.showToast('Popup blocked. Allow popups to export.', 'error'); return; }
                    
                    win.document.write(`
                        <!DOCTYPE html>
                        <html>
                        <head>
                            <meta charset="utf-8">
                            <title>Warehouse to Shop Transfers - ${date}</title>
                            <style>
                                * { margin: 0; padding: 0; box-sizing: border-box; }
                                body { 
                                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; 
                                    line-height: 1.6; 
                                    color: #333; 
                                    background: #fff;
                                    padding: 20px;
                                }
                                .header { 
                                    text-align: center; 
                                    margin-bottom: 30px; 
                                    padding: 20px 0;
                                    border-bottom: 3px solid #3b82f6;
                                }
                                .company-name { 
                                    font-size: 28px; 
                                    font-weight: bold; 
                                    color: #1e40af; 
                                    margin-bottom: 5px;
                                    letter-spacing: 1px;
                                }
                                .report-title { 
                                    font-size: 18px; 
                                    color: #64748b; 
                                    font-weight: 500;
                                }
                                .report-date { 
                                    font-size: 14px; 
                                    color: #64748b; 
                                    margin-top: 5px;
                                }
                                .summary-section {
                                    background: #f8fafc;
                                    padding: 20px;
                                    border-radius: 8px;
                                    margin-bottom: 25px;
                                    border-left: 4px solid #3b82f6;
                                }
                                .summary-title {
                                    font-size: 16px;
                                    font-weight: 600;
                                    color: #1e40af;
                                    margin-bottom: 15px;
                                }
                                .summary-grid {
                                    display: grid;
                                    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
                                    gap: 15px;
                                }
                                .summary-item {
                                    background: white;
                                    padding: 15px;
                                    border-radius: 6px;
                                    border: 1px solid #e2e8f0;
                                }
                                .summary-label {
                                    font-size: 12px;
                                    color: #64748b;
                                    text-transform: uppercase;
                                    letter-spacing: 0.5px;
                                    margin-bottom: 5px;
                                }
                                .summary-value {
                                    font-size: 20px;
                                    font-weight: bold;
                                    color: #1e40af;
                                }
                                .table-section {
                                    margin-top: 25px;
                                }
                                .table-title {
                                    font-size: 16px;
                                    font-weight: 600;
                                    color: #1e40af;
                                    margin-bottom: 15px;
                                }
                                table { 
                                    width: 100%; 
                                    border-collapse: collapse; 
                                    background: white;
                                    border-radius: 8px;
                                    overflow: hidden;
                                    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
                                }
                                th { 
                                    background: #3b82f6; 
                                    color: white; 
                                    padding: 12px 8px; 
                                    text-align: left; 
                                    font-weight: 600;
                                    font-size: 13px;
                                }
                                td { 
                                    padding: 10px 8px; 
                                    border-bottom: 1px solid #e5e7eb; 
                                    font-size: 13px;
                                }
                                tr:nth-child(even) { background: #f8fafc; }
                                tr:hover { background: #f1f5f9; }
                                .text-right { text-align: right; }
                                .no-data {
                                    text-align: center;
                                    color: #64748b;
                                    font-style: italic;
                                    padding: 40px;
                                }
                                @media print {
                                    body { padding: 0; }
                                    .header { margin-bottom: 20px; }
                                }
                            </style>
                        </head>
                        <body>
                            <div class="header">
                                <div class="company-name">NOBLE KING ENTERPRISE</div>
                                <div class="report-title">Warehouse to Shop Transfers Report</div>
                                <div class="report-date">${new Date(date).toLocaleDateString('en-US', { 
                                    weekday: 'long', 
                                    year: 'numeric', 
                                    month: 'long', 
                                    day: 'numeric' 
                                })}</div>
                            </div>
                            
                            <div class="summary-section">
                                <div class="summary-title">Transfer Summary</div>
                                <div class="summary-grid">
                                    <div class="summary-item">
                                        <div class="summary-label">Total Transfers</div>
                                        <div class="summary-value">${totalTransfers}</div>
                                    </div>
                                    <div class="summary-item">
                                        <div class="summary-label">Total Quantity</div>
                                        <div class="summary-value">${totalQuantity}</div>
                                    </div>
                                    <div class="summary-item">
                                        <div class="summary-label">Report Date</div>
                                        <div class="summary-value">${date}</div>
                                    </div>
                                </div>
                            </div>
                            
                            <div class="table-section">
                                <div class="table-title">Transfer Details</div>
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Time</th>
                                            <th>Product</th>
                                            <th class="text-right">Quantity</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${rows || '<tr><td colspan="3" class="no-data">No transfers recorded for this date</td></tr>'}
                                    </tbody>
                                </table>
                            </div>
                        </body>
                        </html>
                    `);
                    
                    win.document.close();
                    win.focus();
                    setTimeout(() => { win.print(); win.close(); }, 300);
                });
            }
            
            // Form submission
            if (transferForm) {
                transferForm.addEventListener('submit', (e) => {
                    e.preventDefault();
                    this.recordTransfer();
                });
            }
        },
        
        loadTransfersForDate(date) {
            const transfersKey = `noble_king_transfers_${date}`;
            state.transfers = JSON.parse(localStorage.getItem(transfersKey) || '[]');
            this.updateTransfersTable();
            
            // Show notification if no transfers found for the selected date
            if (state.transfers.length === 0) {
                ProductManager.showToast(`No transfers found for ${date}`, 'info');
            }
        },
        
        setupAutocomplete() {
            const transferProductInput = document.getElementById('transfer-product');
            const transferSuggestions = document.getElementById('transfer-suggestions');
            
            if (transferProductInput && transferSuggestions) {
                let highlightedIndex = -1;
                
                transferProductInput.addEventListener('input', (e) => {
                    const query = e.target.value.trim().toLowerCase();
                    
                    if (query.length < 1) {
                        transferSuggestions.hidden = true;
                        return;
                    }
                    
                    // Filter products that have warehouse stock
                    const suggestions = state.products
                        .filter(product => 
                            product.name.toLowerCase().includes(query) && 
                            product.warehouseStock > 0
                        )
                        .slice(0, 8);
                    
                    if (suggestions.length === 0) {
                        transferSuggestions.hidden = true;
                        return;
                    }
                    
                    const suggestionsHTML = suggestions.map((product, index) => {
                        const name = product.name;
                        const highlightedName = name.replace(
                            new RegExp(`(${query})`, 'gi'),
                            '<strong>$1</strong>'
                        );
                        return `<div class="suggestion-item" data-index="${index}" data-name="${name}" data-warehouse-stock="${product.warehouseStock}">
                            ${highlightedName}
                            <div class="suggestion-details">
                                <span class="suggestion-stock">${product.warehouseStock} in warehouse</span>
                            </div>
                        </div>`;
                    }).join('');
                    
                    transferSuggestions.innerHTML = suggestionsHTML;
                    transferSuggestions.hidden = false;
                    highlightedIndex = -1;
                    
                    // Add click listeners
                    transferSuggestions.querySelectorAll('.suggestion-item').forEach(item => {
                        item.addEventListener('click', () => {
                            transferProductInput.value = item.dataset.name;
                            transferSuggestions.hidden = true;
                            this.updateProductInfo(item.dataset.name, parseInt(item.dataset.warehouseStock));
                        });
                    });
                });
                
                // Keyboard navigation
                transferProductInput.addEventListener('keydown', (e) => {
                    const items = transferSuggestions.querySelectorAll('.suggestion-item');
                    
                    if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        highlightedIndex = Math.min(highlightedIndex + 1, items.length - 1);
                        this.updateHighlight(items, highlightedIndex);
                    } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        highlightedIndex = Math.max(highlightedIndex - 1, -1);
                        this.updateHighlight(items, highlightedIndex);
                    } else if (e.key === 'Enter' && highlightedIndex >= 0) {
                        e.preventDefault();
                        const selectedItem = items[highlightedIndex];
                        if (selectedItem) {
                            transferProductInput.value = selectedItem.dataset.name;
                            transferSuggestions.hidden = true;
                            this.updateProductInfo(selectedItem.dataset.name, parseInt(selectedItem.dataset.warehouseStock));
                        }
                    } else if (e.key === 'Escape') {
                        transferSuggestions.hidden = true;
                        highlightedIndex = -1;
                    }
                });
                
                // Close suggestions when clicking outside
                document.addEventListener('click', (e) => {
                    if (!transferProductInput.contains(e.target) && !transferSuggestions.contains(e.target)) {
                        transferSuggestions.hidden = true;
                    }
                });
            }
        },
        
        updateHighlight(items, index) {
            items.forEach((item, i) => {
                if (i === index) {
                    item.classList.add('highlighted');
                } else {
                    item.classList.remove('highlighted');
                }
            });
        },
        
        updateProductInfo(productName, warehouseStock) {
            const productInfo = document.getElementById('transfer-product-info');
            if (productInfo) {
                productInfo.innerHTML = `
                    <div class="product-details">
                        <span class="product-stock">Available in warehouse: ${warehouseStock} units</span>
                    </div>
                `;
            }
        },
        
        recordTransfer() {
            const form = document.getElementById('transfer-form');
            const formData = new FormData(form);
            
            const transferData = {
                date: formData.get('transferDate'),
                product: formData.get('transferProduct'),
                quantity: parseInt(formData.get('transferQuantity')),
                time: new Date().toLocaleTimeString()
            };
            
            // Find the product
            const product = state.products.find(p => p.name === transferData.product);
            if (!product) {
                ProductManager.showToast('Product not found!', 'error');
                return;
            }
            
            // Check warehouse stock availability
            if (product.warehouseStock < transferData.quantity) {
                ProductManager.showToast(`Insufficient warehouse stock! Only ${product.warehouseStock} available.`, 'error');
                return;
            }
            
            // Record transfer
            const transferRecord = {
                id: Date.now().toString(),
                ...transferData,
                user: state.currentUser?.username || 'Unknown'
            };
            
            // Update product stock (warehouse to shop)
            product.warehouseStock -= transferData.quantity;
            product.shopStock += transferData.quantity;
            product.lastUpdated = new Date().toISOString();
            
            // Add to transfer records
            state.transfers.push(transferRecord);
            
            // Save everything
            ProductManager.saveProducts();
            this.saveTransfers();
            
            // Update UI
            this.updateTransfersTable();
            ProductManager.updateProductsTable();
            
            // Show contextual success toast
            ProductManager.showToast(`Product transferred from Warehouse to Shop: ${transferData.quantity} ${transferData.product}`, 'success');

            // Reset form
            form.reset();
            document.getElementById('transfer-date').value = new Date().toISOString().split('T')[0];
            document.getElementById('transfer-product-info').innerHTML = '';
        },
        
        updateTransfersTable(sortBy = 'time', sortDir = 'desc') {
            const tbody = document.getElementById('transfers-table-body');
            const summary = document.getElementById('transfers-summary');
            
            if (!tbody || !summary) return;

            if (state.transfers.length === 0) {
                tbody.innerHTML = '<tr><td colspan="4" class="text-center">No transfers recorded for this date</td></tr>';
                summary.innerHTML = 'No transfer data available';
                return;
            }
            
            // Sort transfers by time (newest first)
            const sortedTransfers = [...state.transfers].sort((a, b) => {
                let valA = a[sortBy];
                let valB = b[sortBy];

                if (sortBy === 'time') {
                    valA = new Date(`1970/01/01 ${a.time}`);
                    valB = new Date(`1970/01/01 ${b.time}`);
                }

                if (valA < valB) return sortDir === 'asc' ? -1 : 1;
                if (valA > valB) return sortDir === 'asc' ? 1 : -1;
                return 0;
            });
            
            tbody.innerHTML = sortedTransfers.map(transfer => `
                <tr>
                    <td>${transfer.time}</td>
                    <td>${transfer.product}</td>
                    <td class="text-right">${transfer.quantity}</td>
                    <td class="no-print">
                        <button class="btn btn-sm btn-danger" onclick="TransferManager.deleteTransfer('${transfer.id}')" title="Delete transfer">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <polyline points="3,6 5,6 21,6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                <path d="M8 6V4C8 3.46957 8.21071 2.96086 8.58579 2.58579C8.96086 2.21071 9.46957 2 10 2H14C14.5304 2 15.0391 2.21071 15.4142 2.58579C15.7893 2.96086 16 3.46957 16 4V6M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6H19Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                <line x1="10" y1="11" x2="10" y2="17" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                <line x1="14" y1="11" x2="14" y2="17" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                        </button>
                    </td>
                </tr>
            `).join('');
            
            // Calculate summary
            const totalTransfers = state.transfers.reduce((sum, transfer) => sum + transfer.quantity, 0);
            summary.innerHTML = `Total Items Transferred: ${totalTransfers}`;
        },
        
        deleteTransfer(transferId) {
            const transfer = state.transfers.find(t => t.id === transferId);
            if (!transfer) return;
            
            if (confirm(`Delete transfer of ${transfer.quantity} ${transfer.product}?`)) {
                // Reverse the transfer (move back to warehouse)
                const product = state.products.find(p => p.name === transfer.product);
                if (product) {
                    product.warehouseStock += transfer.quantity;
                    product.shopStock -= transfer.quantity;
                    product.lastUpdated = new Date().toISOString();
                    ProductManager.saveProducts();
                    ProductManager.updateProductsTable();
                }
                
                // Remove transfer
                const transferIndex = state.transfers.findIndex(t => t.id === transferId);
                if (transferIndex !== -1) {
                    state.transfers.splice(transferIndex, 1);
                    this.saveTransfers();
                    this.updateTransfersTable();
                    ProductManager.showToast('Transfer deleted and stock restored!', 'success');
                }
            }
        }
    };
    
    // ===== TABLE SORTER =====
    const TableSorter = {
        sortState: {}, // { tableId: { column: 'name', direction: 'asc' } }

        init() {
            document.querySelectorAll('th.sortable').forEach(th => {
                th.addEventListener('click', () => {
                    const table = th.closest('table');
                    if (!table) return;
                    const tableId = table.id;
                    const sortBy = th.dataset.sort;
                    this.sortTable(tableId, sortBy);
                });
            });
        },

        sortTable(tableId, sortBy) {
            const currentSort = this.sortState[tableId] || { column: null, direction: 'asc' };
            let direction = 'asc';

            if (currentSort.column === sortBy) {
                direction = currentSort.direction === 'asc' ? 'desc' : 'asc';
            }

            this.sortState[tableId] = { column: sortBy, direction };

            switch (tableId) {
                case 'products-table':
                    ProductManager.updateProductsTable(sortBy, direction);
                    break;
                case 'sales-table':
                    SalesManager.updateSalesTable(sortBy, direction);
                    break;
                case 'transfers-table':
                    TransferManager.updateTransfersTable(sortBy, direction);
                    break;
            }

            this.updateHeaderStyles(tableId, sortBy, direction);
        },

        updateHeaderStyles(tableId, sortBy, direction) {
            const table = document.getElementById(tableId);
            if (!table) return;

            table.querySelectorAll('th.sortable').forEach(th => th.classList.remove('sorted-asc', 'sorted-desc'));
            const sortedTh = table.querySelector(`th[data-sort="${sortBy}"]`);
            if (sortedTh) sortedTh.classList.add(direction === 'asc' ? 'sorted-asc' : 'sorted-desc');
        }
    };

    // ===== DASHBOARD MANAGER =====
    const DashboardManager = {
        chart: null,
        init() {
            this.updateKPIs();
            this.createCharts();
            this.setupExport();
            this.setupDebtorsModal();
        },

        getChartTheme() {
            const isLight = document.body.classList.contains('light-mode');
            return {
                textColor: isLight ? '#111827' : '#e5e7eb',
                gridColor: isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)',
                accentColor: isLight ? 'rgba(59, 130, 246, 0.6)' : 'rgba(96, 165, 250, 0.8)'
            };
        },

        updateChartThemes() {
            if (this.chart) {
                this.createCharts();
            }
        },

        setupExport() {
            // Top products export removed with chart
        },
        
        setupDebtorsModal() {
            const topDebtorCard = document.getElementById('top-debtor-card');
            const debtorsModal = document.getElementById('debtors-modal');
            const debtorsModalClose = document.getElementById('debtors-modal-close');
            
            if (topDebtorCard && debtorsModal) {
                topDebtorCard.addEventListener('click', () => {
                    this.showDebtorsModal();
                });
            }
            
            if (debtorsModalClose && debtorsModal) {
                debtorsModalClose.addEventListener('click', () => {
                    this.hideDebtorsModal();
                });
            }
            
            // Close modal when clicking backdrop
            if (debtorsModal) {
                debtorsModal.addEventListener('click', (e) => {
                    if (e.target === debtorsModal) {
                        this.hideDebtorsModal();
                    }
                });
            }
        },
        
        showDebtorsModal() {
            const debtorsModal = document.getElementById('debtors-modal');
            if (debtorsModal) {
                this.populateDebtorsModal();
                debtorsModal.classList.add('active');
                debtorsModal.setAttribute('aria-hidden', 'false');
                // Lock background scrolling while modal is open
                try { document.body.style.overflow = 'hidden'; } catch (e) { /* ignore */ }
                // Focus the list for keyboard scrolling
                const firstItem = document.querySelector('#debtors-list .attendant-card');
                if (firstItem) firstItem.setAttribute('tabindex', '-1');
                if (firstItem) firstItem.focus();
            }
        },
        
        hideDebtorsModal() {
            const debtorsModal = document.getElementById('debtors-modal');
            if (debtorsModal) {
                debtorsModal.classList.remove('active');
                debtorsModal.setAttribute('aria-hidden', 'true');
                // Restore background scrolling
                try { document.body.style.overflow = ''; } catch (e) { /* ignore */ }
            }
        },
        
        populateDebtorsModal() {
            // Get all debtors from the past week
            const debtorTotals = {};
            const now = new Date();
            const isoDay = (now.getDay() + 6) % 7;
            const weekStart = new Date(now);
            weekStart.setDate(now.getDate() - isoDay);
            
            let totalOutstanding = 0;
            
            for (let i = 0; i < 7; i++) {
                const d = new Date(weekStart);
                d.setDate(weekStart.getDate() + i);
                if (d > now) break;
                const key = `noble_king_sales_${d.toISOString().split('T')[0]}`;
                const daySales = JSON.parse(localStorage.getItem(key) || '[]');
                daySales.forEach(s => {
                    const outstanding = s.outstanding || 0;
                    if (outstanding > 0) {
                        const client = (s.client || '').trim();
                        if (client) {
                            debtorTotals[client] = (debtorTotals[client] || 0) + outstanding;
                            totalOutstanding += outstanding;
                        }
                    }
                });
            }
            
            // Update modal stats
            const totalDebtorsCount = document.getElementById('total-debtors-count');
            const totalOutstandingAmount = document.getElementById('total-outstanding-amount');
            const debtorsList = document.getElementById('debtors-list');
            
            if (totalDebtorsCount) {
                totalDebtorsCount.textContent = Object.keys(debtorTotals).length;
            }
            
            if (totalOutstandingAmount) {
                totalOutstandingAmount.textContent = `GHS ${totalOutstanding.toFixed(2)}`;
            }
            
            if (debtorsList) {
                if (Object.keys(debtorTotals).length === 0) {
                    debtorsList.innerHTML = `
                        <div class="enhanced-empty-state">
                            <div class="empty-state-icon">
                                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M9 12L11 14L15 10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                    <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/>
                                </svg>
                            </div>
                            <div class="empty-state-content">
                                <h3 class="empty-state-title">No Outstanding Debts</h3>
                                <p class="empty-state-description">All clients have paid in full this week!</p>
                            </div>
                        </div>
                    `;
                    // Make the list container focusable for keyboard users
                    debtorsList.setAttribute('tabindex', '0');
                } else {
                    // Sort debtors by amount (highest first)
                    const sortedDebtors = Object.entries(debtorTotals)
                        .sort(([,a], [,b]) => b - a);
                    
                    debtorsList.innerHTML = sortedDebtors.map(([client, amount]) => `
                        <div class="attendant-card" role="button">
                            <div class="attendant-avatar" aria-hidden="true">
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M20 21V19C20 17.9391 19.5786 16.9217 18.8284 16.1716C18.0783 15.4214 17.0609 15 16 15H8C6.93913 15 5.92172 15.4214 5.17157 16.1716C4.42143 16.9217 4 17.9391 4 19V21" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                    <circle cx="12" cy="7" r="4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                </svg>
                            </div>
                            <div class="attendant-info">
                                <div class="attendant-name">${client}</div>
                                <div class="attendant-role attendant-debt-amount">Outstanding: GHS ${amount.toFixed(2)}</div>
                            </div>
                        </div>
                    `).join('');

                    // Ensure the list container is focusable so users can tab to it and scroll using keyboard
                    debtorsList.setAttribute('tabindex', '0');

                    // Make each card focusable and add simple keyboard navigation
                    debtorsList.querySelectorAll('.attendant-card').forEach((card) => {
                        card.setAttribute('tabindex', '0');
                        card.addEventListener('click', () => card.focus());
                    });

                    if (!debtorsList._keyboardBound) {
                        debtorsList.addEventListener('keydown', (e) => {
                            const focusable = Array.from(debtorsList.querySelectorAll('.attendant-card'));
                            if (!focusable.length) return;
                            const idx = focusable.indexOf(document.activeElement);
                            if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                focusable[Math.min(idx + 1, focusable.length - 1)]?.focus();
                            } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                focusable[Math.max(idx - 1, 0)]?.focus();
                            } else if (e.key === 'Home') {
                                e.preventDefault();
                                focusable[0].focus();
                            } else if (e.key === 'End') {
                                e.preventDefault();
                                focusable[focusable.length - 1].focus();
                            }
                        });
                        debtorsList._keyboardBound = true;
                    }
                }
            }
        },

        updateKPIs() {
            const today = new Date().toISOString().split('T')[0];
            const todayKey = `noble_king_sales_${today}`;
            const todaySales = JSON.parse(localStorage.getItem(todayKey) || '[]');
            // Helper to compute sale total and quantity supporting old and new formats
            const saleTotal = (s) => {
                if (s == null) return 0;
                if (typeof s.totalAmount === 'number') return s.totalAmount;
                if (typeof s.total === 'number') return s.total;
                if (Array.isArray(s.items) && s.items.length) {
                    return s.items.reduce((acc, it) => acc + (typeof it.total === 'number' ? it.total : ((it.quantity || 0) * (it.unitPrice || 0))), 0);
                }
                return 0;
            };

            const saleQuantity = (s) => {
                if (s == null) return 0;
                if (typeof s.totalQuantity === 'number') return s.totalQuantity;
                if (typeof s.quantity === 'number') return s.quantity;
                if (Array.isArray(s.items) && s.items.length) {
                    return s.items.reduce((acc, it) => acc + (it.quantity || 0), 0);
                }
                return 0;
            };

            const todayRevenue = todaySales.reduce((sum, s) => sum + saleTotal(s), 0);
            const todayCount = todaySales.length;

            const kpiTodayRevenue = document.getElementById('kpi-today-revenue');
            const kpiTodayCount = document.getElementById('kpi-today-sales-count');
            if (kpiTodayRevenue) kpiTodayRevenue.textContent = `GHS ${todayRevenue.toFixed(2)}`;
            if (kpiTodayCount) kpiTodayCount.textContent = `${todayCount}`;

            // This week's revenue (Mon-Sun), using ISO week start (Monday)
            let weekRevenue = 0;
            const productTotals = {};
            const now = new Date();
            const isoDay = (now.getDay() + 6) % 7; // 0 = Monday, 6 = Sunday
            const weekStart = new Date(now);
            weekStart.setDate(now.getDate() - isoDay);
            for (let i = 0; i < 7; i++) {
                const d = new Date(weekStart);
                d.setDate(weekStart.getDate() + i);
                if (d > now) break; // don't include future days
                const key = `noble_king_sales_${d.toISOString().split('T')[0]}`;
                const daySales = JSON.parse(localStorage.getItem(key) || '[]');
                weekRevenue += daySales.reduce((sum, s) => sum + saleTotal(s), 0);
                // Accumulate per-product totals for the week. Support both formats.
                daySales.forEach(s => {
                    if (Array.isArray(s.items) && s.items.length) {
                        s.items.forEach(it => {
                            const name = it.product || 'Unknown';
                            productTotals[name] = (productTotals[name] || 0) + (it.quantity || 0);
                        });
                    } else {
                        const name = s.product || 'Unknown';
                        productTotals[name] = (productTotals[name] || 0) + (s.quantity || 0);
                    }
                });
            }
            const kpi7day = document.getElementById('kpi-7day-revenue');
            if (kpi7day) kpi7day.textContent = `GHS ${weekRevenue.toFixed(2)}`;

            // Debts KPIs
            let outstandingSum = 0;
            const debtorTotals = {}; // client -> outstanding
            const todayString = today;
            const dates = [];
            const now2 = new Date();
            const isoDay2 = (now2.getDay() + 6) % 7;
            const weekStart2 = new Date(now2);
            weekStart2.setDate(now2.getDate() - isoDay2);
            for (let i = 0; i < 7; i++) {
                const d = new Date(weekStart2);
                d.setDate(weekStart2.getDate() + i);
                if (d > now2) break;
                const key = `noble_king_sales_${d.toISOString().split('T')[0]}`;
                const daySales = JSON.parse(localStorage.getItem(key) || '[]');
                daySales.forEach(s => {
                    const out = s.outstanding || 0;
                    outstandingSum += out;
                    const client = (s.client || '').trim();
                    if (client) debtorTotals[client] = (debtorTotals[client] || 0) + out;
                });
            }
            const kpiDebt = document.getElementById('kpi-outstanding-debts');
            if (kpiDebt) kpiDebt.textContent = `GHS ${outstandingSum.toFixed(2)}`;
            const kpiTopDebtor = document.getElementById('kpi-top-debtor');
            if (kpiTopDebtor) {
                let topName = '--';
                let topAmt = 0;
                for (const [name, amt] of Object.entries(debtorTotals)) {
                    if (amt > topAmt) { topAmt = amt; topName = `${name} (GHS ${amt.toFixed(2)})`; }
                }
                kpiTopDebtor.textContent = topName;
            }
            
            // Weekly best seller
            const kpiWeeklyBestSeller = document.getElementById('kpi-weekly-best-seller');
            if (kpiWeeklyBestSeller) {
                let bestSeller = '--';
                let bestQuantity = 0;
                for (const [product, quantity] of Object.entries(productTotals)) {
                    if (quantity > bestQuantity) { 
                        bestQuantity = quantity; 
                        bestSeller = `${product} (${quantity} sold)`; 
                    }
                }
                kpiWeeklyBestSeller.textContent = bestSeller;
            }
        },

        createCharts() {
            this.updateKPIs();
            // Top products chart removed
            return;
        }
    };

    // ===== PRODUCT ANALYTICS =====
    const ProductAnalytics = {
        chart: null,

        init() {
            const closeBtn = document.getElementById('product-analytics-close');
            if (closeBtn) {
                closeBtn.addEventListener('click', () => this.hide());
            }
        },

        show(productId) {
            const product = state.products.find(p => p.id == productId);
            if (!product) {
                ProductManager.showToast('Product not found for analysis.', 'error');
                return;
            }

            document.getElementById('product-analytics-subtitle').textContent = product.name;

            const { salesData, transferData, chartData } = this.gatherData(productId);

            this.renderChart(chartData);
            this.renderLists(salesData, transferData);

            const modal = document.getElementById('product-analytics-modal');
            modal.classList.add('active');
            modal.removeAttribute('hidden');
            document.body.style.overflow = 'hidden';
        },

        hide() {
            const modal = document.getElementById('product-analytics-modal');
            modal.classList.remove('active');
            modal.setAttribute('hidden', '');
            document.body.style.overflow = '';
            if (this.chart) {
                this.chart.destroy();
                this.chart = null;
            }
        },

        gatherData(productId) {
            const product = state.products.find(p => p.id == productId);
            const salesData = [];
            const transferData = [];
            const chartData = { labels: [], data: [] };

            const today = new Date();
            for (let i = 6; i >= 0; i--) {
                const date = new Date(today);
                date.setDate(today.getDate() - i);
                const dateString = date.toISOString().split('T')[0];
                const dayLabel = date.toLocaleDateString('en-US', { weekday: 'short' });

                chartData.labels.push(dayLabel);

                const salesKey = `noble_king_sales_${dateString}`;
                const allSalesForDay = JSON.parse(localStorage.getItem(salesKey) || '[]');
                // Collect sales entries that include this product either as single-item (legacy) or within items[] (new format)
                const salesForDay = allSalesForDay.filter(s => {
                    if (Array.isArray(s.items) && s.items.length) {
                        return s.items.some(it => (it.product || '').toString() === product.name);
                    }
                    return (s.product || '').toString() === product.name;
                });
                salesData.push(...salesForDay);

                const transfersKey = `noble_king_transfers_${dateString}`;
                const transfersForDay = JSON.parse(localStorage.getItem(transfersKey) || '[]').filter(t => t.product === product.name);
                transferData.push(...transfersForDay);

                // Sum quantities for this product on that day, handling both formats
                const totalSold = salesForDay.reduce((sum, sale) => {
                    if (Array.isArray(sale.items) && sale.items.length) {
                        const qty = sale.items.reduce((a, it) => a + ((it.product === product.name) ? (it.quantity || 0) : 0), 0);
                        return sum + qty;
                    }
                    return sum + (sale.quantity || 0);
                }, 0);
                chartData.data.push(totalSold);
            }

            return {
                salesData: salesData.sort((a, b) => new Date(b.id) - new Date(a.id)),
                transferData: transferData.sort((a, b) => new Date(b.id) - new Date(a.id)),
                chartData
            };
        },

        renderChart(chartData) {
            if (this.chart) this.chart.destroy();
            const ctx = document.getElementById('single-product-chart').getContext('2d');
            const theme = DashboardManager.getChartTheme();

            this.chart = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: chartData.labels,
                    datasets: [{
                        label: 'Units Sold',
                        data: chartData.data,
                        backgroundColor: theme.accentColor,
                        borderColor: theme.accentColor,
                        borderWidth: 1,
                        borderRadius: 4,
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: { beginAtZero: true, ticks: { color: theme.textColor, stepSize: 1 }, grid: { color: theme.gridColor } },
                        x: { ticks: { color: theme.textColor }, grid: { display: false } }
                    },
                    plugins: { legend: { display: false } }
                }
            });
        },

        renderLists(sales, transfers) {
            const salesList = document.getElementById('analytics-sales-list');
            const transfersList = document.getElementById('analytics-transfers-list');

            salesList.innerHTML = sales.length > 0
                ? sales.slice(0, 5).map(s => `<li>Sold ${s.quantity} at ${new Date(s.id).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</li>`).join('')
                : '<li>No recent sales.</li>';

            transfersList.innerHTML = transfers.length > 0
                ? transfers.slice(0, 5).map(t => `<li>Transferred ${t.quantity} at ${new Date(t.id).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</li>`).join('')
                : '<li>No recent transfers.</li>';
        },

        printInvoice(saleId) {
            const sale = state.sales.find(s => s.id === saleId);
            if (!sale) {
                ProductManager.showToast('Sale not found!', 'error');
                return;
            }

            try {
                const win = window.open('', '_blank');
                if (!win) {
                    ProductManager.showToast('Popup blocked. Allow popups to print invoices.', 'error');
                    return;
                }

                // Generate invoice number
                const invoiceNumber = `NK-${saleId.slice(-6).toUpperCase()}`;
                const currentDate = new Date().toLocaleDateString();
                const currentTime = new Date().toLocaleTimeString();

                // Generate items HTML
                let itemsHTML = '';
                if (sale.items && sale.items.length > 0) {
                    // New format: multiple items
                    itemsHTML = sale.items.map(item => `
                        <tr>
                            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${item.product}</td>
                            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: center;">${item.quantity}</td>
                            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">GHS ${item.total.toFixed(2)}</td>
                        </tr>
                    `).join('');
                } else {
                    // Old format: single item
                    itemsHTML = `
                        <tr>
                            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${sale.product}</td>
                            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: center;">${sale.quantity}</td>
                            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">GHS ${sale.total.toFixed(2)}</td>
                        </tr>
                    `;
                }

                const totalAmount = sale.totalAmount || sale.total;
                const amountPaid = sale.amountPaid || sale.total;
                const outstanding = sale.outstanding || (totalAmount - amountPaid);

                win.document.write(`
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <meta charset="utf-8">
                        <title>Invoice ${invoiceNumber} - NOBLE KING ENTERPRISE</title>
                        <style>
                            @page { margin: 20mm; }
                            body { 
                                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; 
                                margin: 0; 
                                padding: 0; 
                                background: white;
                                color: #333;
                                line-height: 1.4;
                            }
                            .header { 
                                text-align: center; 
                                margin-bottom: 30px; 
                                padding: 20px 0;
                                border-bottom: 3px solid #2563eb;
                            }
                            .company-name { 
                                font-size: 28px; 
                                font-weight: bold; 
                                color: #2563eb; 
                                margin-bottom: 5px;
                                text-transform: uppercase;
                                letter-spacing: 2px;
                            }
                            .company-tagline {
                                font-size: 14px;
                                color: #64748b;
                                margin-bottom: 10px;
                            }
                            .invoice-title { 
                                font-size: 24px; 
                                font-weight: bold; 
                                color: #1e293b; 
                                margin-top: 20px;
                            }
                            .invoice-details { 
                                display: flex; 
                                justify-content: space-between; 
                                margin-bottom: 30px; 
                                flex-wrap: wrap;
                            }
                            .invoice-info, .client-info { 
                                flex: 1; 
                                min-width: 250px;
                                margin-bottom: 15px;
                            }
                            .info-section h3 { 
                                font-size: 16px; 
                                color: #374151; 
                                margin-bottom: 10px;
                                border-bottom: 2px solid #e5e7eb;
                                padding-bottom: 5px;
                            }
                            .info-item { 
                                margin-bottom: 5px; 
                                font-size: 14px;
                            }
                            .info-label { 
                                font-weight: 600; 
                                color: #4b5563;
                            }
                            table { 
                                width: 100%; 
                                border-collapse: collapse; 
                                margin-bottom: 30px;
                                box-shadow: 0 1px 3px rgba(0,0,0,0.1);
                            }
                            th { 
                                background: #2563eb; 
                                color: white; 
                                padding: 12px 8px; 
                                text-align: left; 
                                font-weight: 600;
                                font-size: 14px;
                            }
                            td { 
                                padding: 8px; 
                                border-bottom: 1px solid #e5e7eb; 
                                font-size: 14px;
                            }
                            .total-section { 
                                text-align: right; 
                                margin-top: 20px;
                            }
                            .total-row { 
                                margin-bottom: 8px; 
                                font-size: 16px;
                            }
                            .total-label { 
                                font-weight: 600; 
                                color: #374151;
                            }
                            .total-amount { 
                                font-weight: bold; 
                                color: #2563eb;
                            }
                            .grand-total { 
                                font-size: 18px; 
                                font-weight: bold; 
                                color: #1e293b;
                                border-top: 2px solid #2563eb;
                                padding-top: 10px;
                                margin-top: 15px;
                            }
                            .payment-status {
                                margin-top: 20px;
                                padding: 15px;
                                border-radius: 8px;
                                text-align: center;
                                font-weight: 600;
                                font-size: 16px;
                            }
                            .paid-full {
                                background: #dcfce7;
                                color: #166534;
                                border: 2px solid #22c55e;
                            }
                            .partial-paid {
                                background: #fef3c7;
                                color: #92400e;
                                border: 2px solid #f59e0b;
                            }
                            .footer { 
                                margin-top: 40px; 
                                text-align: center; 
                                font-size: 12px; 
                                color: #64748b;
                                border-top: 1px solid #e5e7eb;
                                padding-top: 20px;
                            }
                            @media print {
                                body { margin: 0; }
                                .no-print { display: none; }
                            }
                        </style>
                    </head>
                    <body>
                        <div class="header">
                            <div class="company-name">NOBLE KING ENTERPRISE</div>
                            <div class="company-tagline">Quality Products • Trusted Service • Excellence in Business</div>
                            <div class="invoice-title">INVOICE</div>
                        </div>

                        <div class="invoice-details">
                            <div class="invoice-info">
                                <h3>Invoice Details</h3>
                                <div class="info-item"><span class="info-label">Invoice No:</span> ${invoiceNumber}</div>
                                <div class="info-item"><span class="info-label">Date:</span> ${currentDate}</div>
                                <div class="info-item"><span class="info-label">Time:</span> ${currentTime}</div>
                                <div class="info-item"><span class="info-label">Sales Rep:</span> ${sale.user || 'Staff'}</div>
                            </div>
                            <div class="client-info">
                                <h3>Bill To</h3>
                                <div class="info-item"><span class="info-label">Customer:</span> ${sale.client || 'Walk-in Customer'}</div>
                                ${sale.clientPhone ? `<div class="info-item"><span class="info-label">Phone:</span> ${sale.clientPhone}</div>` : ''}
                                <div class="info-item"><span class="info-label">Payment:</span> ${sale.paymentStatus === 'full' ? 'Paid in Full' : 'Partial Payment'}</div>
                            </div>
                        </div>

                        <table>
                            <thead>
                                <tr>
                                    <th>Description</th>
                                    <th style="text-align: center;">Qty</th>
                                    <th style="text-align: right;">Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${itemsHTML}
                            </tbody>
                        </table>

                        <div class="total-section">
                            <div class="total-row">
                                <span class="total-label">Subtotal:</span> 
                                <span class="total-amount">GHS ${totalAmount.toFixed(2)}</span>
                            </div>
                            ${outstanding > 0 ? `
                                <div class="total-row">
                                    <span class="total-label">Amount Paid:</span> 
                                    <span class="total-amount">GHS ${amountPaid.toFixed(2)}</span>
                                </div>
                                <div class="total-row">
                                    <span class="total-label">Outstanding:</span> 
                                    <span class="total-amount">GHS ${outstanding.toFixed(2)}</span>
                                </div>
                            ` : ''}
                            <div class="total-row grand-total">
                                <span class="total-label">Total Amount:</span> 
                                <span class="total-amount">GHS ${totalAmount.toFixed(2)}</span>
                            </div>
                        </div>

                        <div class="payment-status ${sale.paymentStatus === 'full' ? 'paid-full' : 'partial-paid'}">
                            ${sale.paymentStatus === 'full' ? '✓ PAYMENT COMPLETED' : '⚠ PARTIAL PAYMENT - OUTSTANDING BALANCE'}
                        </div>

                        <div class="footer">
                            <p>Thank you for your business!</p>
                            <p>NOBLE KING ENTERPRISE - Your Trusted Business Partner</p>
                            <p>For inquiries, contact us at your registered business address</p>
                        </div>
                    </body>
                    </html>
                `);

                win.document.close();
                win.focus();
                
                // Auto-print after a short delay
                setTimeout(() => {
                    win.print();
                    setTimeout(() => win.close(), 1000);
                }, 500);

                ProductManager.showToast('Invoice generated successfully!', 'success');
            } catch (err) {
                console.error('Error generating invoice:', err);
                ProductManager.showToast('Failed to generate invoice', 'error');
            }
    },

    // Print a combined receipt for the customer who owns the given saleId for all purchases that day
        printCustomerReceiptForSale(saleId) {
            const sale = state.sales.find(s => s.id === saleId);
            if (!sale) {
                ProductManager.showToast('Sale not found!', 'error');
                return;
            }

            // Determine the date for the sale (use sale.date if present, else currently selected date)
            const saleDate = sale.date || document.getElementById('sale-date')?.value || new Date().toISOString().split('T')[0];
            const salesKey = `noble_king_sales_${saleDate}`;
            const allSalesForDate = JSON.parse(localStorage.getItem(salesKey) || '[]');

            // Determine the client identifier to match (prefer client + phone if available)
            const clientName = sale.client || '';
            const clientPhone = sale.clientPhone || '';

            // Collect all sales that match the same client for that date
            const matchingSales = allSalesForDate.filter(s => {
                if (!clientName && !clientPhone) return false;
                // If both client and phone exist on the original sale, match both
                if (clientName && clientPhone) {
                    return (s.client === clientName) || (s.clientPhone === clientPhone) || (s.client && s.client.includes(clientName));
                }
                // Otherwise match by client name or phone if present
                if (clientName) return s.client === clientName || (s.client && s.client.includes(clientName));
                if (clientPhone) return s.clientPhone === clientPhone;
                return false;
            });

            if (!matchingSales || matchingSales.length === 0) {
                ProductManager.showToast('No other sales found for this customer today.', 'info');
                return;
            }

            try {
                const win = window.open('', '_blank');
                if (!win) { ProductManager.showToast('Popup blocked. Allow popups to print receipts.','error'); return; }

                const invoiceNumber = `NK-CUST-${saleDate.replace(/-/g,'')}-${(clientName || clientPhone).toString().slice(0,6)}`;
                const currentDate = new Date().toLocaleDateString();
                const currentTime = new Date().toLocaleTimeString();

                // Aggregate items across matching sales
                const aggregated = {};
                let totalAmount = 0;
                let totalQuantity = 0;

                matchingSales.forEach(s => {
                    if (Array.isArray(s.items) && s.items.length) {
                        s.items.forEach(it => {
                            const key = `${it.product}__${it.unitPrice}`;
                            if (!aggregated[key]) aggregated[key] = { product: it.product, unitPrice: it.unitPrice, qty: 0, total: 0 };
                            aggregated[key].qty += (it.quantity || 0);
                            aggregated[key].total += (it.total || (it.quantity * it.unitPrice) || 0);
                            totalAmount += (it.total || (it.quantity * it.unitPrice) || 0);
                            totalQuantity += (it.quantity || 0);
                        });
                    } else {
                        // legacy single-item sale
                        const key = `${s.product}__${s.total / (s.quantity || 1)}`;
                        if (!aggregated[key]) aggregated[key] = { product: s.product, unitPrice: (s.total / (s.quantity || 1)), qty: 0, total: 0 };
                        aggregated[key].qty += (s.quantity || 0);
                        aggregated[key].total += (s.total || 0);
                        totalAmount += (s.total || 0);
                        totalQuantity += (s.quantity || 0);
                    }
                });

                const itemsHTML = Object.values(aggregated).map(it => `
                    <tr>
                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${it.product}</td>
                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: center;">${it.qty}</td>
                        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">GHS ${it.total.toFixed(2)}</td>
                    </tr>
                `).join('');

                win.document.write(`
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <meta charset="utf-8">
                        <title>Customer Receipt ${invoiceNumber} - NOBLE KING ENTERPRISE</title>
                        <style>
                            @page { margin: 20mm; }
                            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin:0; padding:0; background:white; color:#333; }
                            .header { text-align:center; margin-bottom:20px; padding: 16px 0; border-bottom: 3px solid #2563eb; }
                            .company-name { font-size:22px; font-weight:700; color:#2563eb; letter-spacing:1px; }
                            .invoice-title { font-size:18px; font-weight:700; margin-top:8px; }
                            .info { display:flex; justify-content:space-between; margin:12px 0; flex-wrap:wrap; }
                            .info div { min-width:200px; }
                            table { width:100%; border-collapse:collapse; margin-top:10px; }
                            th { background:#2563eb; color:#fff; padding:10px; text-align:left; }
                            td { padding:8px; border-bottom:1px solid #e5e7eb; }
                            .total { text-align:right; margin-top:12px; font-weight:700; color:#2563eb; }
                            .footer { text-align:center; margin-top:16px; font-size:12px; color:#64748b; }
                            @media print { .no-print{display:none;} }
                        </style>
                    </head>
                    <body>
                        <div class="header">
                            <div class="company-name">NOBLE KING ENTERPRISE</div>
                            <div class="invoice-title">CUSTOMER RECEIPT</div>
                        </div>

                        <div class="info">
                            <div>
                                <div><strong>Receipt No:</strong> ${invoiceNumber}</div>
                                <div><strong>Date:</strong> ${saleDate}</div>
                                <div><strong>Time:</strong> ${currentTime}</div>
                            </div>
                            <div>
                                <div><strong>Customer:</strong> ${clientName || 'Walk-in Customer'}</div>
                                ${clientPhone ? `<div><strong>Phone:</strong> ${clientPhone}</div>` : ''}
                                <div><strong>Items:</strong> ${totalQuantity}</div>
                            </div>
                        </div>

                        <table>
                            <thead>
                                <tr><th>Description</th><th style="text-align:center">Qty</th><th style="text-align:right">Total</th></tr>
                            </thead>
                            <tbody>
                                ${itemsHTML}
                            </tbody>
                        </table>

                        <div class="total">Total: GHS ${totalAmount.toFixed(2)}</div>

                        <div class="footer">
                            <p>Thank you for your purchase!</p>
                            <p>NOBLE KING ENTERPRISE - Your Trusted Business Partner</p>
                        </div>
                    </body>
                    </html>
                `);

                win.document.close(); win.focus();
                setTimeout(() => { win.print(); setTimeout(() => win.close(), 800); }, 400);
                ProductManager.showToast('Customer receipt generated', 'success');
            } catch (err) {
                console.error('Error printing customer receipt:', err);
                ProductManager.showToast('Failed to print customer receipt', 'error');
            }
        }
    };

    // Make managers globally accessible
    window.SalesManager = SalesManager;
    window.TransferManager = TransferManager;
    window.Auth = Auth;
    
    
    // Initialize when DOM is ready
    function initApp() {
        console.log('🚀 Noble King Enterprise System Loading...');
        Auth.init();
        ProductManager.init();
        SalesManager.init();
        TransferManager.init();
        DashboardManager.init();
        TableSorter.init();
        ProductAnalytics.init();
        // Initialize intl-tel-input on phone fields if available
        try {
            const phoneFields = ['login-phone', 'register-phone'];
            phoneFields.forEach(id => {
                const input = document.getElementById(id);
                if (input && window.intlTelInput) {
                    const iti = window.intlTelInput(input, {
                        initialCountry: 'gh',
                        utilsScript: 'https://cdn.jsdelivr.net/npm/intl-tel-input@19.5.3/build/js/utils.js',
                        separateDialCode: true,
                        nationalMode: false,
                        autoPlaceholder: 'aggressive',
                    });
                    input._iti = iti;
                    
                    // Clear placeholder when user starts typing
                    input.addEventListener('input', () => {
                        if (input.value && input.value.length > 0) {
                            input.setAttribute('placeholder', '');
                            input.style.color = 'var(--text-primary)';
                            // Force hide placeholder with CSS
                            input.style.setProperty('--placeholder-color', 'transparent');
                            // Remove placeholder completely
                            input.removeAttribute('placeholder');
                        }
                    });
                    
                    // Also clear on keydown for immediate response
                    input.addEventListener('keydown', () => {
                        if (input.value && input.value.length > 0) {
                            input.setAttribute('placeholder', '');
                            input.style.color = 'var(--text-primary)';
                            input.removeAttribute('placeholder');
                        }
                    });
                    
                    // Clear placeholder on any character input
                    input.addEventListener('keypress', () => {
                        setTimeout(() => {
                            if (input.value && input.value.length > 0) {
                                input.removeAttribute('placeholder');
                                input.style.color = 'var(--text-primary)';
                            }
                        }, 10);
                    });
                    
                    // Handle focus - show placeholder if empty
                    input.addEventListener('focus', () => {
                        if (!input.value || input.value.length === 0) {
                            input.setAttribute('placeholder', iti.getNumberPlaceholder() || 'Phone number');
                        } else {
                            input.setAttribute('placeholder', '');
                        }
                    });
                    
                    // Handle blur - restore placeholder if empty
                    input.addEventListener('blur', () => {
                        if (!input.value || input.value.length === 0) {
                            input.setAttribute('placeholder', iti.getNumberPlaceholder() || 'Phone number');
                        }
                    });
                    
                    // Ensure text color is visible
                    input.style.color = 'var(--text-primary)';
                }
            });
        } catch (e) {
            console.warn('intl-tel-input not available:', e);
        }
        // Back to Top behavior (manager only)
        const backToTop = document.getElementById('back-to-top');
        if (backToTop) {
            const toggleVisibility = () => {
                const nearBottom = (window.innerHeight + window.scrollY) >= (document.body.offsetHeight - 200);
                backToTop.style.display = nearBottom ? 'inline-flex' : 'none';
            };
            window.addEventListener('scroll', toggleVisibility);
            window.addEventListener('resize', toggleVisibility);
            toggleVisibility();
            backToTop.addEventListener('click', () => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
        }
        console.log('✅ System Ready!');
    }
    
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initApp);
      } else {
        initApp();
      }
    
})();
