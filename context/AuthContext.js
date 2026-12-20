"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { getAdditionalUserInfo, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { doc, getDoc, increment, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db, googleProvider, hasFirebaseConfig } from "@/lib/firebase";
import { clearGuestSessionData, transferGuestDataToAccount } from "@/lib/guestMigration";

const AuthContext = createContext(null);

function getProfileKey(uid) {
  return `vex_user_profile_${uid}`;
}

function loadStoredProfile(uid) {
  const savedProfile = localStorage.getItem(getProfileKey(uid));

  if (!savedProfile) {
    return null;
  }

  try {
    return JSON.parse(savedProfile);
  } catch (error) {
    console.error("Error loading user profile:", error);
    localStorage.removeItem(getProfileKey(uid));
    return null;
  }
}

function saveStoredProfile(uid, profile) {
  const profileToSave = {
    ...profile,
    updatedAt: new Date().toISOString(),
  };

  localStorage.setItem(getProfileKey(uid), JSON.stringify(profileToSave));
  return profileToSave;
}

function requireAuth() {
  if (!auth) {
    throw new Error("Firebase environment variables are missing.");
  }

  return auth;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(hasFirebaseConfig ? undefined : null); // undefined = loading, null = signed out
  const [profile, setProfile] = useState(hasFirebaseConfig ? undefined : null); // undefined = loading, null = needs onboarding
  const [authError, setAuthError] = useState(
    hasFirebaseConfig ? null : "Firebase configuration is missing or invalid. Set NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, NEXT_PUBLIC_FIREBASE_PROJECT_ID, and NEXT_PUBLIC_FIREBASE_APP_ID, then redeploy."
  );
  const [totalUserCount, setTotalUserCount] = useState(null);
  const [transferNotice, setTransferNotice] = useState(null);

  useEffect(() => {
    if (!hasFirebaseConfig || !auth) {
      return undefined;
    }

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser ?? null);
      setProfile(firebaseUser ? loadStoredProfile(firebaseUser.uid) : null);
    });
    return () => unsubscribe();
  }, []);

  // Register signed-in accounts in Firestore `users/{uid}` and increment public `stats/users.total` for new users
  useEffect(() => {
    if (!hasFirebaseConfig || !db) {
      return undefined;
    }

    const statsRef = doc(db, "stats", "users");

    if (user && !user.isGuest) {
      const userRef = doc(db, "users", user.uid);
      getDoc(userRef)
        .then(async (snap) => {
          const isFirstRecord = !snap.exists();
          await setDoc(
            userRef,
            {
              uid: user.uid,
              email: user.email || "",
              displayName: user.displayName || "",
              lastSeenAt: serverTimestamp(),
              ...(isFirstRecord ? { createdAt: serverTimestamp() } : {}),
            },
            { merge: true }
          );

          if (isFirstRecord) {
            await setDoc(
              statsRef,
              { total: increment(1), updatedAt: serverTimestamp() },
              { merge: true }
            );
          }
        })
        .catch((error) => {
          console.warn("Could not sync user account count:", error?.code || error);
        });
    }

    // Public single-doc listener so Guest Mode also sees total users without exposing any emails
    const unsubscribeStats = onSnapshot(
      statsRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const total = docSnap.data()?.total;
          if (typeof total === "number") {
            setTotalUserCount(total);
          }
        }
      },
      (error) => {
        console.warn("User stats listener unavailable:", error?.code || error);
      }
    );

    return () => {
      unsubscribeStats();
    };
  }, [user]);

  const signInWithGoogle = async () => {
    if (!hasFirebaseConfig) {
      throw new Error("Firebase is not configured. Please set NEXT_PUBLIC_FIREBASE_* environment variables.");
    }
    return signInWithPopup(requireAuth(), googleProvider);
  };

  const signUpWithGoogle = async () => {
    if (!hasFirebaseConfig) {
      throw new Error("Firebase is not configured. Please set NEXT_PUBLIC_FIREBASE_* environment variables.");
    }
    const credential = await signInWithPopup(requireAuth(), googleProvider);
    return { credential, isNewUser: Boolean(getAdditionalUserInfo(credential)?.isNewUser) };
  };

  const enterGuestMode = () => {
    const guestUser = {
      uid: "guest-user",
      displayName: "Guest User",
      email: "guest@vexcentral.app",
      photoURL: null,
      isGuest: true,
    };

    const guestProfile = {
      name: "Guest User",
      preferredName: "Guest",
      teamName: "Guest Preview",
      completedOnboarding: true,
      isGuest: true,
      createdAt: new Date().toISOString(),
    };

    setUser(guestUser);
    setProfile(guestProfile);
    setAuthError(null);
  };

  const signInFromGuest = async ({ transferData = false } = {}) => {
    if (!hasFirebaseConfig) {
      throw new Error("Firebase is not configured. Please set NEXT_PUBLIC_FIREBASE_* environment variables.");
    }
    const credential = await signInWithPopup(requireAuth(), googleProvider);
    const isNewUser = Boolean(getAdditionalUserInfo(credential)?.isNewUser);
    let transferred = false;

    // Only keep the demo walkthrough for brand-new accounts
    if (!isNewUser) {
      sessionStorage.removeItem("vex_product_tour_offer");
      sessionStorage.removeItem("vex_product_tour_step");
      window.dispatchEvent(new Event("vex-tour:finished"));
    }

    if (transferData) {
      if (isNewUser) {
        await transferGuestDataToAccount(credential.user);
        transferred = true;
        setTransferNotice(null);
      } else {
        clearGuestSessionData();
        setTransferNotice({
          type: "warning",
          message: "Account already exists with this email. Your guest data could not be transferred.",
        });
      }
    } else {
      clearGuestSessionData();
      setTransferNotice(null);
    }

    setUser(credential.user);
    setProfile(loadStoredProfile(credential.user.uid));
    return {
      credential,
      isNewUser,
      transferred,
      reason: transferData && !isNewUser ? "existing_account" : null,
    };
  };

  const clearTransferNotice = () => setTransferNotice(null);

  const logout = async () => {
    if (user?.isGuest) {
      clearGuestSessionData();
      setUser(null);
      setProfile(null);
      return;
    }

    await signOut(requireAuth());
  };

  const saveProfile = (profileData) => {
    if (!user) {
      throw new Error("You must be signed in to save your profile.");
    }

    if (user.isGuest) {
      throw new Error("Guest preview mode does not save profile changes.");
    }

    const savedProfile = saveStoredProfile(user.uid, {
      ...profile,
      ...profileData,
      completedOnboarding: true,
      createdAt: profile?.createdAt ?? new Date().toISOString(),
    });

    setProfile(savedProfile);
    return savedProfile;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        hasFirebaseConfig,
        authError,
        isGuest: Boolean(user?.isGuest),
        totalUserCount,
        transferNotice,
        clearTransferNotice,
        isAuthLoading: user === undefined || (user && profile === undefined),
        signInWithGoogle,
        signUpWithGoogle,
        signInFromGuest,
        enterGuestMode,
        saveProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
