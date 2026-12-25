const everywhere = { origins: ['<all_urls>'] };

/** Montre le bouton tant que l'accès n'est pas accordé. La demande doit suivre le clic sans attente. */
export async function offerAllSites(button, onGranted) {
  button.hidden = await chrome.permissions.contains(everywhere);
  button.addEventListener('click', async () => {
    const granted = await chrome.permissions.request(everywhere);
    button.hidden = granted;
    if (granted) onGranted();
  });
}
