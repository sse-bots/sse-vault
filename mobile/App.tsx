import React, { useEffect, useState } from "react";
import { ActivityIndicator, BackHandler, Keyboard, Pressable, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as ScreenCapture from "expo-screen-capture";
import { PrefsProvider, usePrefs } from "./src/prefs";
import { UpdateModal, UpdateRunningBar, UpdaterProvider } from "./src/Update";
import { AuthProvider, useAuth } from "./src/auth";
import { VaultProvider, useVault } from "./src/vault";
import { c } from "./src/theme";
import SignIn from "./src/screens/SignIn";
import PinScreen from "./src/screens/Pin";
import Home from "./src/screens/Home";
import Domain from "./src/screens/Domain";
import Authenticator from "./src/screens/Authenticator";
import Health from "./src/screens/Health";
import Detail from "./src/screens/Detail";
import Form from "./src/screens/Form";
import Import from "./src/screens/Import";
import Settings from "./src/screens/Settings";
import Trash from "./src/screens/Trash";
import Archive from "./src/screens/Archive";

type Tab = "vault" | "auth" | "security" | "settings";
type Overlay =
  | { kind: "detail"; id: string; prev?: Overlay }
  | { kind: "domain"; domainKey: string }
  | {
      kind: "form";
      id?: string;
      presetUrl?: string;
      presetEmail?: string;
      presetPassword?: string;
      lockedDomain?: string;
      presetParentId?: string;
      prev?: Overlay;
    }
  | { kind: "import" }
  | { kind: "trash" }
  | { kind: "archive"; prev?: Overlay }
  | null;

// Survives theme-change remounts so you stay on the same tab.
let lastTab: Tab = "vault";

function OfflineBar() {
  const { offline, reconnect, busy } = useAuth();
  const { savedAt, pendingSyncCount, syncing, syncQueue } = useVault();
  if (!offline && pendingSyncCount === 0) return null;
  return (
    <Pressable
      onPress={() => (offline ? void reconnect() : void syncQueue())}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 16,
        paddingVertical: 8,
        backgroundColor: c.warn + "26",
        borderBottomWidth: 1,
        borderBottomColor: c.warn + "55",
      }}
    >
      <Ionicons name={offline ? "cloud-offline" : "sync"} size={16} color={c.warn} />
      <Text style={{ color: c.text, fontSize: 12, flex: 1 }}>
        {offline
          ? `Offline${pendingSyncCount > 0 ? ` · ${pendingSyncCount} change(s) queued` : savedAt ? ` · synced ${new Date(savedAt).toLocaleTimeString()}` : ""}`
          : `${pendingSyncCount} offline change(s) pending sync`}
      </Text>
      <Text style={{ color: c.warn, fontWeight: "800", fontSize: 12 }}>
        {busy || syncing ? "Syncing…" : offline ? "Reconnect" : "Sync now"}
      </Text>
    </Pressable>
  );
}

type TabDef = {
  id: Tab;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
};

/** Floating pill navigation with a raised centre "+" button. */
function FloatingTabBar({
  tabs,
  active,
  onChange,
  onAdd,
}: {
  tabs: TabDef[];
  active: Tab;
  onChange: (t: Tab) => void;
  onAdd: () => void;
}) {
  const [kbd, setKbd] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener("keyboardDidShow", () => setKbd(true));
    const b = Keyboard.addListener("keyboardDidHide", () => setKbd(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  if (kbd) return null; // never sit on top of the keyboard

  const item = (t: TabDef) => {
    const on = active === t.id;
    return (
      <Pressable
        key={t.id}
        onPress={() => onChange(t.id)}
        accessibilityRole="button"
        accessibilityLabel={t.label}
        accessibilityState={{ selected: on }}
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingVertical: 7,
          borderRadius: 999,
          backgroundColor: on ? c.accentSoft : "transparent",
        }}
      >
        <Ionicons name={t.icon} size={21} color={on ? c.accent : c.faint} />
        <Text style={{ color: on ? c.accent : c.faint, fontSize: 10, fontWeight: "700", marginTop: 1 }}>
          {t.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", left: 14, right: 14, bottom: 12 }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 2,
          padding: 6,
          borderRadius: 999,
          backgroundColor: c.card,
          borderWidth: 1,
          borderColor: c.borderStrong,
          elevation: 14,
          shadowColor: "#000",
          shadowOpacity: 0.35,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
        }}
      >
        {item(tabs[0])}
        {item(tabs[1])}
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel="Add new entry"
          style={({ pressed }) => ({
            width: 50,
            height: 50,
            borderRadius: 25,
            marginHorizontal: 6,
            backgroundColor: c.accent,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.85 : 1,
            elevation: 4,
          })}
        >
          <Ionicons name="add" size={28} color={c.accentText} />
        </Pressable>
        {item(tabs[2])}
        {item(tabs[3])}
      </View>
    </View>
  );
}

function Main() {
  const [tab, setTabState] = useState<Tab>(lastTab);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const setTab = (t: Tab) => {
    lastTab = t;
    setTabState(t);
  };

  const back = (): boolean => {
    if (!overlay) return false;
    if (overlay.kind === "detail" || overlay.kind === "form" || overlay.kind === "archive") {
      setOverlay(overlay.prev ?? null);
    } else {
      setOverlay(null);
    }
    return true;
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (back()) return true;
      if (tab !== "vault") {
        setTab("vault");
        return true;
      }
      return false;
    });
    return () => sub.remove();
  });

  const openDetail = (id: string, prev?: Overlay) =>
    setOverlay({ kind: "detail", id, prev });

  let body: React.ReactNode;
  if (overlay?.kind === "detail") {
    body = (
      <Detail
        id={overlay.id}
        onBack={back}
        onEdit={() => setOverlay({ kind: "form", id: overlay.id, prev: overlay })}
        onOpen={(id) => openDetail(id, overlay)}
        onOpenDomain={(d) => setOverlay({ kind: "domain", domainKey: d })}
        onGoHome={() => {
          setOverlay(null);
          setTab("vault");
        }}
        onConnectNew={(parentId) =>
          setOverlay({ kind: "form", presetParentId: parentId, prev: overlay })
        }
      />
    );
  } else if (overlay?.kind === "domain") {
    body = (
      <Domain
        domainKey={overlay.domainKey}
        onBack={back}
        onOpen={(id) => openDetail(id, overlay)}
        onAdd={(lockedDomain) =>
          setOverlay({ kind: "form", lockedDomain, prev: overlay })
        }
      />
    );
  } else if (overlay?.kind === "form") {
    body = (
      <Form
        id={overlay.id}
        presetUrl={overlay.presetUrl}
        presetEmail={overlay.presetEmail}
        presetPassword={overlay.presetPassword}
        lockedDomain={overlay.lockedDomain}
        presetParentId={overlay.presetParentId}
        onClose={back}
      />
    );
  } else if (overlay?.kind === "import") {
    body = <Import onClose={back} />;
  } else if (overlay?.kind === "trash") {
    body = <Trash onBack={back} />;
  } else if (overlay?.kind === "archive") {
    body = <Archive onBack={back} onOpen={(id) => openDetail(id, overlay)} />;
  } else {
    const tabs: TabDef[] = [
      { id: "vault", label: "Vault", icon: "key" },
      { id: "auth", label: "2FA", icon: "timer" },
      { id: "security", label: "Security", icon: "shield-checkmark" },
      { id: "settings", label: "Settings", icon: "settings" },
    ];
    body = (
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1 }}>
          {tab === "vault" && (
            <Home
              onOpen={(id) => openDetail(id)}
              onOpenGroup={(d) => setOverlay({ kind: "domain", domainKey: d })}
              onSecurity={() => setTab("security")}
              onAuthTab={() => setTab("auth")}
              onTrash={() => setOverlay({ kind: "trash" })}
              onArchive={() => setOverlay({ kind: "archive" })}
              onSaveCaptured={(presetUrl, presetEmail, presetPassword) =>
                setOverlay({ kind: "form", presetUrl, presetEmail, presetPassword })
              }
            />
          )}
          {tab === "auth" && (
            <Authenticator onOpen={(id) => openDetail(id)} />
          )}
          {tab === "security" && <Health onOpen={(id) => openDetail(id)} />}
          {tab === "settings" && (
            <Settings
              onImport={() => setOverlay({ kind: "import" })}
              onTrash={() => setOverlay({ kind: "trash" })}
              onArchive={() => setOverlay({ kind: "archive" })}
            />
          )}
        </View>
        <FloatingTabBar
          tabs={tabs}
          active={tab}
          onChange={setTab}
          onAdd={() => setOverlay({ kind: "form" })}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <OfflineBar />
      {body}
    </View>
  );
}

class ScreenErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: c.bg }}>
          <Ionicons name="warning-outline" size={44} color={c.danger} />
          <Text style={{ color: c.text, fontSize: 18, fontWeight: "800", marginTop: 12 }}>
            Something went wrong
          </Text>
          <Text style={{ color: c.muted, fontSize: 12, textAlign: "center", marginTop: 8 }}>
            {this.state.error.message || "Unexpected rendering error."}
          </Text>
          <Pressable
            onPress={() => {
              lastTab = "vault";
              this.setState({ error: null });
            }}
            style={{
              marginTop: 20,
              backgroundColor: c.accent,
              paddingHorizontal: 20,
              paddingVertical: 12,
              borderRadius: 12,
            }}
          >
            <Text style={{ color: c.accentText, fontWeight: "800", fontSize: 14 }}>
              Return to Vault
            </Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

function Root() {
  const { phase } = useAuth();
  const { themeVersion } = usePrefs();
  if (phase === "loading")
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={c.accent} size="large" />
      </View>
    );
  if (phase === "signedOut") return <SignIn />;
  if (phase === "pinSetup" || phase === "pinReset" || phase === "locked") return <PinScreen />;
  return (
    <VaultProvider>
      <ScreenErrorBoundary>
        <Main key={themeVersion} />
      </ScreenErrorBoundary>
    </VaultProvider>
  );
}

function Shell() {
  usePrefs(); // re-render with new colours & radii when the theme changes
  return (
    <>
      <StatusBar style={c.isLight ? "dark" : "light"} />
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <UpdateRunningBar />
        <Root />
        <UpdateModal />
      </SafeAreaView>
    </>
  );
}

export default function App() {
  // Block screenshots and hide the app preview in the recents switcher.
  useEffect(() => {
    void ScreenCapture.preventScreenCaptureAsync().catch(() => {});
  }, []);
  return (
    <SafeAreaProvider>
      <PrefsProvider>
        <AuthProvider>
          <UpdaterProvider>
            <Shell />
          </UpdaterProvider>
        </AuthProvider>
      </PrefsProvider>
    </SafeAreaProvider>
  );
}
