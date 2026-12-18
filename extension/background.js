// Change to your deployed URL before publishing the extension.
const TRUSTLENS_URL = "http://localhost:3000";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "trustlens-check", title: "Check with TrustLens", contexts: ["image"] });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId !== "trustlens-check" || !info.srcUrl) return;
  if (!/^https?:/i.test(info.srcUrl)) return; // data:/blob: images can't be fetched server-side
  chrome.tabs.create({ url: `${TRUSTLENS_URL}/?url=${encodeURIComponent(info.srcUrl)}` });
});
