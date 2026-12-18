export type NotificationStatus = 'native' | 'granted' | 'denied' | 'default' | 'unsupported';

export function getNotificationStatus(): NotificationStatus {
  if (window.focusTickDesktop) return 'native';
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationStatus> {
  if (window.focusTickDesktop) return 'native';
  if (typeof Notification === 'undefined') return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendAppNotification(payload: {
  title: string;
  body: string;
  bringToFront?: boolean;
}): Promise<boolean> {
  if (window.focusTickDesktop) {
    try {
      return await window.focusTickDesktop.notify(payload);
    } catch {
      return false;
    }
  }
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(payload.title, {
        body: payload.body,
        silent: false,
      });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
