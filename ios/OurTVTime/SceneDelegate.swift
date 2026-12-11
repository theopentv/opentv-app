//
//  THE APP WOULD NOT LAUNCH ON iOS 27 WITHOUT THIS FILE.
//
//  1.6.3 build 45 was rejected under guideline 2.1(a) — "crashed on launch",
//  reviewed on an iPad Air on iPadOS 27.0. It was not the iPad and not a
//  feature of 1.6.3. UIKit terminates the process before a single line of our
//  own code runs, and says so:
//
//      _UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption
//      Application failed to launch: UIScene life cycle is required for apps
//      built with this SDK.
//
//  "Built with this SDK" is the whole of it. Apple warned about the scene
//  lifecycle for years, made it a runtime issue in iOS 26, and made it fatal
//  in 27 for anything compiled against the new SDK. So this is not a bug that
//  was introduced — it is a deadline that passed, and every build we ship from
//  now on meets it or does not start. The reviewer's iPad was simply the first
//  iOS 27 device the binary ever met; every phone in this house is on 26.
//
//  EXPO HAS NOT DONE THIS FOR US. `ExpoAppDelegate.swift` still carries
//  `// TODO: - Configuring and Discarding Scenes`, so SDK 57 hands us the old
//  lifecycle and nothing else. This file is therefore hand-written, like the
//  widget target and `FirebaseApp.configure()` — and like them it is destroyed
//  by `npx expo prebuild`, which must never be run here. The matching
//  `UIApplicationSceneManifest` lives in BOTH `Info.plist` (what the local
//  build reads) and `app.json` (so a regenerated project still has it).
//
//  WHAT MOVED, AND WHAT DID NOT. Adopting scenes does not just relocate the
//  window: UIKit stops calling a long list of UIApplicationDelegate methods
//  and sends the scene equivalents instead. `ExpoAppDelegateSubscriberManager`
//  fans those app-delegate methods out to every Expo module that asked for
//  them — notifications, linking, updates — so silently losing them would have
//  broken deep links and background handling in a way no crash would announce.
//  Every handler below therefore forwards to the AppDelegate rather than
//  reimplementing anything. The app delegate stays the one place that decides
//  what a URL means; this file only carries the message now that UIKit has
//  changed who it tells.
//

import React
import UIKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene,
          let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }

    // `UIWindow(windowScene:)` and NOT `UIWindow(frame: UIScreen.main.bounds)`,
    // which is what the app delegate used to do. On an iPad the two are not the
    // same rectangle: the app is resizable (`UIRequiresFullScreen` is false),
    // so the screen's bounds are the whole display while the window is whatever
    // the user has dragged it to. Binding the window to its scene is what makes
    // a resized or split-view window lay out against its own size.
    let window = UIWindow(windowScene: windowScene)
    self.window = window
    appDelegate.window = window

    // A COLD LAUNCH ARRIVES HERE, not at `scene(_:openURLContexts:)`, and
    // getting it to the right place took two attempts.
    //
    // WHO ACTUALLY ANSWERS "what URL opened this app?" On iOS, expo-router
    // does not ask React Native. `link/linking.js` sends the iOS branch
    // straight to `ExpoLinking.getLinkingURL()`; `Linking.getInitialURL()` is
    // the Android branch and is never consulted here. And `getLinkingURL()`
    // reads one variable, `ExpoLinkingRegistry.shared.initialURL`, which is
    // written in exactly one place: `LinkingAppDelegateSubscriber`, from
    // `application(_:open:)` and `application(_:continue:)`.
    //
    // The scene lifecycle stops UIKit calling either of those on a cold
    // launch. So the registry stays nil, `getLinkingURL()` returns nothing,
    // and expo-router falls back to `getRootURL()` -- the home screen.
    //
    // What that costs is the feature this release is built on: every widget in
    // `OpenTVWidgets.swift` is a `Link` or a `widgetURL` into `opentv://`, and
    // a widget is tapped precisely when the app is NOT already running. Tap
    // tonight's episode, land on the home screen. No crash, no log, nothing to
    // notice until somebody complains.
    //
    // FORWARDING IS THE FIX, and it works here for a reason worth stating:
    // the registry is a STORED VALUE, not an event. It does not matter that
    // React Native has not booted when this runs -- the URL sits in the
    // registry until JS is ready to ask for it. (The notification these
    // subscribers also post does go nowhere at this instant, because
    // `ExpoLinkingModule` only observes once JS has added a listener. That is
    // why this cannot deliver the same link twice.)
    for context in connectionOptions.urlContexts {
      _ = appDelegate.application(UIApplication.shared, open: context.url, options: [:])
    }
    for activity in connectionOptions.userActivities {
      _ = appDelegate.application(UIApplication.shared, continue: activity) { _ in }
    }

    // AND the launch options, for anything that asks React Native directly
    // rather than going through Expo. `RCTLinkingManager.getInitialURL` reads
    // `launchOptions[UIApplicationLaunchOptionsURLKey]` and nothing else --
    // a key whose own SDK header now says `API_DEPRECATED("Use UIScene
    // lifecycle and UIScene.ConnectionOptions.URLContexts instead")`. Nothing
    // in this app is on that path today, but a library that calls RN's Linking
    // would otherwise be quietly told the app opened from the home screen.
    var options = appDelegate.launchOptions ?? [:]
    if let url = connectionOptions.urlContexts.first?.url {
      options[.url] = url
    } else if let web = connectionOptions.userActivities.first(where: {
      $0.activityType == NSUserActivityTypeBrowsingWeb
    }) {
      options[.userActivityDictionary] = [
        UIApplication.LaunchOptionsKey.userActivityType: web.activityType,
        "UIApplicationLaunchOptionsUserActivityKey": web,
      ] as [AnyHashable: Any]
    }

    appDelegate.reactNativeFactory?.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: options
    )
  }

  // MARK: - Links, while the app is already running

  //
  // TWO LISTENERS, AND EACH NEEDS ITS OWN CALL. Forwarding to the app delegate
  // reaches Expo's subscribers (the linking registry, Google Sign-In). It does
  // NOT reach React Native: `RCTLinkingManager.application(_:open:)` returns NO
  // and posts nothing once `RCTIsSceneDelegateApp()` is true, and expects
  // `scene(_:openURLContexts:)` instead. expo-router hears warm links ONLY
  // through React Native's `url` event, so without the RCTLinkingManager calls
  // below every `opentv://` tapped while the app was running -- a widget, a
  // club page's button, the App Store event -- opened the app and went nowhere.
  // Cold launches were fine, which is why it hid: they use the registry.
  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    guard let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }
    for context in URLContexts {
      _ = appDelegate.application(UIApplication.shared, open: context.url, options: [:])
    }
    RCTLinkingManager.scene(scene, openURLContexts: URLContexts)
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    guard let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }
    _ = appDelegate.application(UIApplication.shared, continue: userActivity) { _ in }
    RCTLinkingManager.scene(scene, continue: userActivity)
  }

  // MARK: - Lifecycle
  //
  // These five are the ones UIKit stops sending to the app delegate once a
  // scene manifest exists. React Native itself is fine either way — `AppState`
  // listens for the UIApplication *notifications*, which are still posted —
  // but Expo's subscribers are wired to the delegate *methods*, and those
  // would simply never fire again. Forwarding keeps the app's observable
  // behaviour identical to build 45's on iOS 26.

  func sceneDidBecomeActive(_ scene: UIScene) {
    (UIApplication.shared.delegate as? AppDelegate)?.applicationDidBecomeActive(UIApplication.shared)
  }

  func sceneWillResignActive(_ scene: UIScene) {
    (UIApplication.shared.delegate as? AppDelegate)?.applicationWillResignActive(UIApplication.shared)
  }

  func sceneWillEnterForeground(_ scene: UIScene) {
    (UIApplication.shared.delegate as? AppDelegate)?.applicationWillEnterForeground(UIApplication.shared)
  }

  func sceneDidEnterBackground(_ scene: UIScene) {
    (UIApplication.shared.delegate as? AppDelegate)?.applicationDidEnterBackground(UIApplication.shared)
  }

  func sceneDidDisconnect(_ scene: UIScene) {
    (UIApplication.shared.delegate as? AppDelegate)?.applicationWillTerminate(UIApplication.shared)
  }
}
