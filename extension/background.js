import { openCheck } from "./shared.js";

// Right-click menu: on selected text (a message, a UPI ID, a upi:// link) and on links.
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "check-selection",
      title: "Check “%s” with Scam Shield",
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: "check-link",
      title: "Check this link with Scam Shield",
      contexts: ["link"],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === "check-selection") openCheck(info.selectionText);
  else if (info.menuItemId === "check-link") openCheck(info.linkUrl);
});
