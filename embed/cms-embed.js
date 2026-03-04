(function() {
    'use strict';
  
    const scriptTag = document.currentScript;
    const apiKey = scriptTag.getAttribute('data-api-key');
    const apiUrl = scriptTag.src.replace('/embed/cms-embed.js', '');
    const autoInit = scriptTag.getAttribute('data-auto-init') !== 'false';
  
    if (!apiKey) {
      console.error('CMS: No API key provided');
      return;
    }
  
    class CMSClient {
      constructor() {
        this.content = {};
        this.initialized = false;
        this.editMode = false;
        this.overlay = null;
      }
  
      async init() {
        try {
          await this.fetchContent();
          this.wrapElements();
          this.applyContent();
          this.setupMutationObserver();
          this.initialized = true;
          console.log('CMS: Initialized successfully');
        } catch (error) {
          console.error('CMS: Initialization failed', error);
        }
      }
  
      async fetchContent() {
        const page = window.location.pathname;
        const response = await fetch(`${apiUrl}/api/content/public/${apiKey}?page=${encodeURIComponent(page)}`);
        const data = await response.json();
        
        if (data.success) {
          this.content = data.data;
        }
      }
  
      wrapElements() {
        // Find all text elements
        const textSelectors = 'h1, h2, h3, h4, h5, h6, p, span:not([class*="cms-"]), a, button, label';
        const imageSelectors = 'img:not([data-cms-id])';
        const videoSelectors = 'video:not([data-cms-id]), iframe[src*="youtube"]:not([data-cms-id]), iframe[src*="vimeo"]:not([data-cms-id])';
  
        this.wrapElementsBySelector(textSelectors, 'text');
        this.wrapElementsBySelector(imageSelectors, 'image');
        this.wrapElementsBySelector(videoSelectors, 'video');
      }
  
      wrapElementsBySelector(selector, type) {
        const elements = document.querySelectorAll(selector);
        
        elements.forEach((el, index) => {
          // Skip if already wrapped or inside editor
          if (el.closest('[data-cms-wrapper]') || el.closest('.cms-editor')) return;
  
          const contentId = `cms-${type}-${this.generateId()}`;
          const wrapper = document.createElement('div');
          wrapper.setAttribute('data-cms-wrapper', '');
          wrapper.setAttribute('data-cms-id', contentId);
          wrapper.setAttribute('data-cms-type', type);
          wrapper.style.position = 'relative';
          wrapper.style.display = type === 'image' || type === 'video' ? 'inline-block' : 'block';
  
          // Wrap element
          el.parentNode.insertBefore(wrapper, el);
          wrapper.appendChild(el);
  
          // Add edit indicator
          const indicator = document.createElement('div');
          indicator.className = 'cms-edit-indicator';
          indicator.innerHTML = '✎';
          indicator.style.cssText = `
            position: absolute;
            top: -10px;
            right: -10px;
            width: 24px;
            height: 24px;
            background: #3b82f6;
            color: white;
            border-radius: 50%;
            display: none;
            align-items: center;
            justify-content: center;
            font-size: 12px;
            cursor: pointer;
            z-index: 9999;
            box-shadow: 0 2px 4px rgba(0,0,0,0.2);
          `;
          
          indicator.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.openEditor(contentId, type, el);
          });
  
          wrapper.appendChild(indicator);
  
          // Store reference
          if (!this.content[contentId]) {
            this.content[contentId] = {
              element: el,
              type: type,
              originalContent: type === 'image' ? el.src : type === 'video' ? el.src || el.currentSrc : el.innerHTML
            };
          }
        });
      }
  
      applyContent() {
        Object.keys(this.content).forEach(id => {
          const item = this.content[id];
          if (item.content && item.element) {
            if (item.type === 'image') {
              item.element.src = item.content;
            } else if (item.type === 'video') {
              item.element.src = item.content;
            } else {
              item.element.innerHTML = item.content;
            }
          }
        });
      }
  
      enableEditMode() {
        this.editMode = true;
        document.body.classList.add('cms-edit-mode');
        
        // Show all indicators
        document.querySelectorAll('.cms-edit-indicator').forEach(el => {
          el.style.display = 'flex';
        });
  
        // Add floating toolbar
        this.createToolbar();
      }
  
      disableEditMode() {
        this.editMode = false;
        document.body.classList.remove('cms-edit-mode');
        
        document.querySelectorAll('.cms-edit-indicator').forEach(el => {
          el.style.display = 'none';
        });
  
        if (this.toolbar) {
          this.toolbar.remove();
          this.toolbar = null;
        }
      }
  
      createToolbar() {
        this.toolbar = document.createElement('div');
        this.toolbar.className = 'cms-toolbar';
        this.toolbar.style.cssText = `
          position: fixed;
          bottom: 20px;
          right: 20px;
          background: white;
          padding: 12px 20px;
          border-radius: 8px;
          box-shadow: 0 4px 12px rgba(0,0,0,0.15);
          z-index: 10000;
          display: flex;
          gap: 12px;
          align-items: center;
          font-family: system-ui, -apple-system, sans-serif;
        `;
  
        this.toolbar.innerHTML = `
          <span style="font-weight: 600; color: #374151;">CMS Edit Mode</span>
          <button id="cms-save" style="
            background: #3b82f6;
            color: white;
            border: none;
            padding: 8px 16px;
            border-radius: 4px;
            cursor: pointer;
            font-weight: 500;
          ">Save Changes</button>
          <button id="cms-close" style="
            background: #ef4444;
            color: white;
            border: none;
            padding: 8px 16px;
            border-radius: 4px;
            cursor: pointer;
            font-weight: 500;
          ">Close</button>
        `;
  
        document.body.appendChild(this.toolbar);
  
        this.toolbar.querySelector('#cms-save').addEventListener('click', () => this.saveChanges());
        this.toolbar.querySelector('#cms-close').addEventListener('click', () => this.disableEditMode());
      }
  
      openEditor(contentId, type, element) {
        // Create modal overlay
        const overlay = document.createElement('div');
        overlay.className = 'cms-modal-overlay';
        overlay.style.cssText = `
          position: fixed;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: rgba(0,0,0,0.5);
          z-index: 10001;
          display: flex;
          align-items: center;
          justify-content: center;
        `;
  
        const modal = document.createElement('div');
        modal.className = 'cms-modal';
        modal.style.cssText = `
          background: white;
          padding: 24px;
          border-radius: 12px;
          width: 90%;
          max-width: 600px;
          max-height: 80vh;
          overflow-y: auto;
        `;
  
        let editorHTML = '';
        
        if (type === 'text') {
          editorHTML = `
            <h3 style="margin-top: 0; color: #111827;">Edit Text</h3>
            <textarea id="cms-editor-content" style="
              width: 100%;
              min-height: 150px;
              padding: 12px;
              border: 1px solid #d1d5db;
              border-radius: 6px;
              font-size: 14px;
              resize: vertical;
            ">${element.innerText}</textarea>
          `;
        } else if (type === 'image') {
          editorHTML = `
            <h3 style="margin-top: 0; color: #111827;">Replace Image</h3>
            <div style="margin-bottom: 16px;">
              <img src="${element.src}" style="max-width: 100%; max-height: 200px; border-radius: 4px;">
            </div>
            <input type="file" id="cms-image-upload" accept="image/*" style="margin-bottom: 12px;">
            <div style="color: #6b7280; font-size: 14px;">Or enter URL:</div>
            <input type="text" id="cms-image-url" value="${element.src}" style="
              width: 100%;
              padding: 8px 12px;
              border: 1px solid #d1d5db;
              border-radius: 6px;
              margin-top: 8px;
            ">
          `;
        }
  
        modal.innerHTML = `
          ${editorHTML}
          <div style="display: flex; gap: 12px; justify-content: flex-end; margin-top: 20px;">
            <button id="cms-cancel" style="
              padding: 8px 16px;
              border: 1px solid #d1d5db;
              background: white;
              border-radius: 6px;
              cursor: pointer;
            ">Cancel</button>
            <button id="cms-confirm" style="
              padding: 8px 16px;
              background: #3b82f6;
              color: white;
              border: none;
              border-radius: 6px;
              cursor: pointer;
            ">Save</button>
          </div>
        `;
  
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
  
        // Event listeners
        overlay.querySelector('#cms-cancel').addEventListener('click', () => overlay.remove());
        
        overlay.querySelector('#cms-confirm').addEventListener('click', async () => {
          if (type === 'text') {
            const newContent = overlay.querySelector('#cms-editor-content').value;
            element.innerText = newContent;
            this.content[contentId].content = newContent;
            this.content[contentId].modified = true;
          } else if (type === 'image') {
            const fileInput = overlay.querySelector('#cms-image-upload');
            const urlInput = overlay.querySelector('#cms-image-url');
            
            if (fileInput.files[0]) {
              // Upload file
              const formData = new FormData();
              formData.append('file', fileInput.files[0]);
              formData.append('websiteId', 'temp'); // You'll need to get this from the API
              
              try {
                const response = await fetch(`${apiUrl}/api/media/upload`, {
                  method: 'POST',
                  body: formData,
                  headers: {
                    'Authorization': 'Bearer ' + this.getToken() // You'll need to implement auth
                  }
                });
                const data = await response.json();
                if (data.success) {
                  element.src = data.data.url;
                  this.content[contentId].content = data.data.url;
                  this.content[contentId].modified = true;
                }
              } catch (err) {
                console.error('Upload failed', err);
              }
            } else {
              element.src = urlInput.value;
              this.content[contentId].content = urlInput.value;
              this.content[contentId].modified = true;
            }
          }
          
          overlay.remove();
        });
  
        // Close on overlay click
        overlay.addEventListener('click', (e) => {
          if (e.target === overlay) overlay.remove();
        });
      }
  
      async saveChanges() {
        const changes = Object.keys(this.content)
          .filter(id => this.content[id].modified)
          .map(id => ({
            id: id,
            content: this.content[id].content
          }));
  
        if (changes.length === 0) {
          alert('No changes to save');
          return;
        }
  
        try {
          const response = await fetch(`${apiUrl}/api/content/bulk-update`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer ' + this.getToken()
            },
            body: JSON.stringify({ updates: changes })
          });
  
          const data = await response.json();
          if (data.success) {
            alert('Changes saved successfully!');
            changes.forEach(change => {
              delete this.content[change.id].modified;
            });
          }
        } catch (error) {
          console.error('Save failed', error);
          alert('Failed to save changes');
        }
      }
  
      setupMutationObserver() {
        const observer = new MutationObserver((mutations) => {
          mutations.forEach((mutation) => {
            if (mutation.type === 'childList') {
              setTimeout(() => this.wrapElements(), 100);
            }
          });
        });
  
        observer.observe(document.body, {
          childList: true,
          subtree: true
        });
      }
  
      generateId() {
        return Math.random().toString(36).substring(2, 10);
      }
  
      getToken() {
        // Implement token retrieval (e.g., from localStorage or cookie)
        return localStorage.getItem('cms_token') || '';
      }
    }
  
    // Initialize
    window.CMS = new CMSClient();
    
    if (autoInit) {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => window.CMS.init());
      } else {
        window.CMS.init();
      }
    }
  
    // Expose API
    window.CMS.init = () => window.CMS.init();
    window.CMS.enableEditMode = () => window.CMS.enableEditMode();
    window.CMS.disableEditMode = () => window.CMS.disableEditMode();
  
  })();