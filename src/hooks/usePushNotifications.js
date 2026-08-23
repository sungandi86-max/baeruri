import { useCallback, useEffect, useState } from "react";
import {
  disablePushForCurrentDevice,
  enablePushForCurrentDevice,
  fetchCurrentDevicePushState,
  getNotificationPermission,
  getPushCapability,
  PushSubscriptionError,
} from "../services/pushSubscriptions";

export function usePushNotifications({ memberId }) {
  const capability = getPushCapability();
  const [status, setStatus] = useState("loading");
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const refresh = useCallback(async () => {
    if (!memberId) {
      setStatus("off");
      return;
    }
    if (!capability.supported) {
      setStatus("unsupported");
      return;
    }
    if (capability.iPhone && !capability.standalone) {
      setStatus("ios_install_required");
      return;
    }
    if (getNotificationPermission() === "denied") {
      setStatus("denied");
      return;
    }
    try {
      const state = await fetchCurrentDevicePushState(memberId);
      setStatus(state.active ? "on" : "off");
      setErrorMessage("");
    } catch {
      setStatus("error");
      setErrorMessage("휴대폰 알림 상태를 불러오지 못했어요.");
    }
  }, [capability.iPhone, capability.standalone, capability.supported, memberId]);

  useEffect(() => { void refresh(); }, [refresh]);

  const enable = async () => {
    setBusy(true);
    setErrorMessage("");
    try {
      await enablePushForCurrentDevice(memberId);
      setStatus("on");
    } catch (error) {
      const code = error instanceof PushSubscriptionError ? error.code : "unknown";
      if (code === "denied") setStatus("denied");
      else if (code === "ios_install_required") setStatus("ios_install_required");
      else setStatus("error");
      setErrorMessage(error instanceof Error ? error.message : "휴대폰 알림을 켜지 못했어요.");
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setErrorMessage("");
    try {
      await disablePushForCurrentDevice(memberId);
      setStatus("off");
    } catch {
      setErrorMessage("이 기기의 알림을 끄지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setBusy(false);
    }
  };

  return { status, busy, errorMessage, enable, disable, refresh };
}
