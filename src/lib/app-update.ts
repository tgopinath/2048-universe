'use client';
// Keeps installed Android copies on the latest Play Store build: on launch (and when the app comes back to the
// foreground) it asks Google Play whether a newer version exists and, if so, runs Play's immediate in-app update
// (full-screen "Update" flow; the app restarts on the new version). Only works for installs that came from Play.
import { AppUpdate, AppUpdateAvailability } from '@capawesome/capacitor-app-update';
import { App } from '@capacitor/app';
import { isNative, platform } from './platform';

let busy = false;

async function checkForUpdate() {
  if (busy) return;
  busy = true;
  try {
    const info = await AppUpdate.getAppUpdateInfo();
    if (info.updateAvailability === AppUpdateAvailability.UPDATE_IN_PROGRESS) {
      await AppUpdate.performImmediateUpdate(); // resume an update the player left half-way
    } else if (info.updateAvailability === AppUpdateAvailability.UPDATE_AVAILABLE) {
      if (info.immediateUpdateAllowed) await AppUpdate.performImmediateUpdate();
      else if (info.flexibleUpdateAllowed) {
        await AppUpdate.startFlexibleUpdate();
        await AppUpdate.completeFlexibleUpdate();
      }
    }
  } catch {
    // Not installed from Play (debug/sideloaded build), offline, or the player cancelled — try again next launch.
  } finally {
    busy = false;
  }
}

let started = false;
/** Call once at startup. No-op on the website and iOS. */
export function initAppUpdates() {
  if (started || !isNative() || platform() !== 'android') return;
  started = true;
  checkForUpdate();
  App.addListener('resume', () => { checkForUpdate(); });
}
