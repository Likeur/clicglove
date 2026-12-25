// Chromium de Playwright, ou CHROME=/chemin/vers/chrome.
import { homedir } from 'node:os';
import puppeteer from 'puppeteer-core';

const executablePath = process.env.CHROME ?? `${homedir()}/Library/Caches/ms-playwright/chromium-1260/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
export const launch = (options = {}) => puppeteer.launch({ executablePath, headless: true, ...options });
