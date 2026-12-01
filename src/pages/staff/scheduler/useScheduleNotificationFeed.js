import { useEffect, useMemo, useState } from 'react'
import {
  isNotificationForUser,
  persistScheduleNotifications,
  readScheduleNotifications,
  scheduleNotificationsEvent,
  scheduleNotificationsStorageKey,
} from './scheduleNotifications.js'
import { getScheduleActor } from './schedulePermissions.js'

export function useScheduleNotificationFeed(role) {
  const actor = useMemo(() => getScheduleActor(role), [role])
  const [notifications, setNotifications] = useState(readScheduleNotifications)

  useEffect(() => {
    const syncNotifications = (event) => {
      setNotifications(Array.isArray(event.detail?.notifications)
        ? event.detail.notifications
        : readScheduleNotifications())
    }
    const onStorage = (event) => {
      if (event.key === scheduleNotificationsStorageKey) setNotifications(readScheduleNotifications())
    }
    window.addEventListener(scheduleNotificationsEvent, syncNotifications)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(scheduleNotificationsEvent, syncNotifications)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const visibleNotifications = useMemo(() => notifications
    .filter((notification) => isNotificationForUser(notification, role, actor))
    .map((notification) => ({
      ...notification,
      kind: 'schedule',
      time: new Date(notification.createdAt).toLocaleString(),
    })), [notifications, role, actor])

  const markRead = (notificationId) => {
    persistScheduleNotifications(readScheduleNotifications().map((notification) => (
      notification.id === notificationId ? { ...notification, read: true } : notification
    )))
  }

  const markAllRead = () => {
    persistScheduleNotifications(readScheduleNotifications().map((notification) => ({ ...notification, read: true })))
  }

  return { notifications: visibleNotifications, markRead, markAllRead }
}
