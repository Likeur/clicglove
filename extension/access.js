const everywhere = { origins: ['<all_urls>'] };

/** Shows the button until access is granted. The request must follow the click right away. */
export async function offerAllSites(button, onGranted) {
  button.hidden = await chrome.permissions.contains(everywhere);
  button.addEventListener('click', async () => {
    const granted = await chrome.permissions.request(everywhere);
    button.hidden = granted;
    if (granted) onGranted();
  });
}
