// Choix de l'utilisateur, partagés par les pages de l'extension.
const KEY = 'reglages';
export const settings = () => ({ camera: false, mic: false, cameraId: '', micId: '', fps: 60, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') });
export const change = (values) => localStorage.setItem(KEY, JSON.stringify({ ...settings(), ...values }));

export async function granted(name) {
  return (await navigator.permissions.query({ name })).state === 'granted';
}
