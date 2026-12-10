import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { applyFamilyEdits, familyPhrases, getUnit, guiLines, journey, units } from './src/content';
import { FAMILY_SETTING, readEdits } from './src/engine/family';
import type { ChildProfile, Mission } from './src/content/types';
import type { PhraseProgress } from './src/engine/ladder';
import { greeting, localDay, nextMission, nextScene } from './src/engine/episode';
import { buildAlbum, type AlbumStop, type Postcard } from './src/engine/album';
import { isSleepy } from './src/engine/session';
import { buildPractice } from './src/engine/practice';
import { Gallery } from './src/ui/drawings/Gallery';
import { buildWarmup } from './src/engine/warmup';
import { defaultSettings, readSettings, settingsKey, type ChildSettings } from './src/settings/childSettings';
import type { PlayableBeat } from './src/engine/scene';
import { COINS_PER_TURN, coinsForStars } from './src/engine/rewards';
import { createRecognizer, createSmartReplies } from './src/speech';
import { StubRecognizer } from './src/speech/stub';
import { saveTiming, withTimingLog } from './src/speech/timing';
import { openStore } from './src/store/open';
import { initVoice, setVoiceVolume, stop as stopVoice } from './src/audio/voice';
import { calibrationKey, parseCalibration, setMicProfile } from './src/speech/profile';
import { learn, learnedKey, parseLearned, type Learned, type LearnHow } from './src/engine/learned';
import { endTestSession, LAST_TEST_SESSION_KEY, parseSwitch, startTestSession, TEST_SESSION_KEY } from './src/speech/testLog';
import type { MatchTarget } from './src/engine/match';
import { pauseMusic, playMusic, setMusicVolume } from './src/audio/music';
import { initRecordings } from './src/audio/recordings';
import { SMART_REPLIES, toChildProfile, type Store, type StoredProfile } from './src/store/store';
import { ProfilePicker } from './src/screens/ProfilePicker';
import { ParentZone } from './src/parent/ParentZone';
import { SceneScreen, type TurnLog } from './src/screens/SceneScreen';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import { ShopScreen } from './src/screens/ShopScreen';
import { shop } from './src/content';
import { wearFor } from './src/engine/shop';
import { BigButton } from './src/ui/BigButton';
import { BackButton } from './src/ui/BackButton';
import { MissionScreen } from './src/screens/MissionScreen';
import { AlbumScreen } from './src/screens/AlbumScreen';
import { DoneScreen } from './src/screens/DoneScreen';
import { GuessScreen } from './src/screens/GuessScreen';
import { StoryScreen } from './src/screens/StoryScreen';
import { TogetherScreen } from './src/screens/TogetherScreen';
import { colors } from './src/ui/theme';

type Screen =
  | { name: 'loading' }
  | { name: 'store-error' }
  | { name: 'pick' }
  | { name: 'parent' }
  | { name: 'welcome'; text: string; unitId: string; sceneId: string; album: AlbumStop[] }
  | { name: 'warmup'; unitId: string; sceneId: string; beats: PlayableBeat[] }
  | { name: 'scene'; unitId: string; sceneId: string }
  | { name: 'practice'; unitId: string; sceneId: string; beats: PlayableBeat[]; next: Screen }
  | { name: 'mission'; unitId: string; mission: Mission; rowId: number }
  | { name: 'done'; sleepy: boolean }
  | { name: 'album'; album: AlbumStop[]; back: Screen }
  | { name: 'shop'; back: Screen }
  | { name: 'together'; pair: [StoredProfile, StoredProfile]; reachedUnit: number }
  | { name: 'guess'; pair: [StoredProfile, StoredProfile]; reachedUnit: number }
  | { name: 'story'; pair: [StoredProfile, StoredProfile] };

const MUSIC_SCREENS: Screen['name'][] = ['welcome', 'album', 'done'];

/** The postcard an episode just added (FR-21), shown when it ends. */
type NewPostcard = { card: Postcard; stamp: string; newStop: boolean };

/** Development only: every drawing on one page, at ?gallery in the browser. */
const showGallery = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined' && window.location.search.includes('gallery');

export default function App() {
  if (showGallery) return <Gallery />;
  return <Game />;
}

function Game() {
  const storeRef = useRef<Store | null>(null);
  // Each answer's wait is logged for the parent zone (NFR-01). The developer stub has nothing to time.
  const recognizer = useMemo(() => {
    const base = createRecognizer();
    return base instanceof StubRecognizer ? base : withTimingLog(base, (t) => void (storeRef.current && saveTiming(storeRef.current, t)));
  }, []);
  const smartReplies = useMemo(() => createSmartReplies(), []);
  /** Dad's switch for Gui's smart replies, in the parent zone. Off by default. */
  const [smartOn, setSmartOn] = useState(false);
  const [store, setStore] = useState<Store | null>(null);
  const [profiles, setProfiles] = useState<StoredProfile[]>([]);
  const [stops, setStops] = useState<Record<string, string>>({});
  const [child, setChild] = useState<ChildProfile | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: 'loading' });
  const [coins, setCoins] = useState(0);
  const [progress, setProgress] = useState<Record<string, PhraseProgress>>({});
  /** What Gui is wearing for this child, from his shop (FR-22). */
  const [outfit, setOutfit] = useState<Record<string, string>>({});
  const wear = wearFor(outfit, shop.items);
  /** Phrases said in this episode, for picking the mission (FR-17). */
  const practised = useRef<string[]>([]);
  /** When this child's session started, so Gui gets sleepy after a while (FR-16). */
  const sessionStart = useRef(0);
  /** The warm-up comes once per session, before the first scene (FR-15). */
  const warmedUp = useRef(false);
  const [postcard, setPostcard] = useState<NewPostcard | null>(null);
  /** Dad's settings for the child playing (FR-29). */
  const [settings, setSettings] = useState<ChildSettings>(() => defaultSettings(8, guiLines.session.aimMinutes));

  const refreshProfiles = useCallback(async (s: Store) => {
    const ps = await s.listProfiles();
    const labels: Record<string, string> = {};
    for (const p of ps) {
      const next = nextScene(units, await s.scenesPlayed(p.id));
      labels[p.id] = `Paragem ${getUnit(next.unitId).unit}`;
    }
    setProfiles(ps);
    setStops(labels);
    setSmartOn((await s.getSetting(SMART_REPLIES)) === 'on');
    // Dad's names, accepted versions and phrases (FR-28), laid over the content.
    applyFamilyEdits(readEdits(await s.getSetting(FAMILY_SETTING)));
  }, []);

  const start = useCallback(() => {
    setScreen({ name: 'loading' });
    Promise.all([openStore(), initRecordings()])
      .then(([s]) => s)
      .then(async (s) => {
        storeRef.current = s;
        setStore(s);
        await refreshProfiles(s);
        setScreen({ name: 'pick' });
      })
      .catch((e) => {
        console.warn('Could not open the local store', e);
        setScreen({ name: 'store-error' });
      });
  }, [refreshProfiles]);

  useEffect(() => {
    void initVoice();
    start();
  }, [start]);

  // Gui's tune on the quiet screens only, never where a child talks to the microphone (NFR-10).
  const musicOn = !!child && MUSIC_SCREENS.includes(screen.name);
  useEffect(() => (musicOn ? playMusic() : pauseMusic()), [musicOn]);

  /** What the speech service hears when this child says phrases right (engine/learned.ts). */
  const [learned, setLearned] = useState<Learned>({});
  const onLearn = (say: string, transcript: string, how: LearnHow, target: MatchTarget) => {
    if (!store || !child) return;
    const next = learn(learned, say, transcript, how, target, child.age);
    if (next === learned) return;
    setLearned(next);
    store.setSetting(learnedKey(child.id), JSON.stringify(next)).catch((e) => console.error('Could not save what was learned', e));
  };

  const pick = async (p: StoredProfile) => {
    if (!store) return;
    const c = toChildProfile(p);
    const [prog, wallet, played, last, worn, saved] = await Promise.all([
      store.getProgress(c.id),
      store.getCoins(c.id),
      store.scenesPlayed(c.id),
      store.lastPlayedDay(c.id),
      store.getOutfit(c.id),
      store.getSetting(settingsKey(c.id)),
    ]);
    const chosen = readSettings(saved, c.age, guiLines.session.aimMinutes);
    setSettings(chosen);
    // Their talk button and, once calibrated, their own voice level on this tablet.
    const calibrated = parseCalibration(await store.getSetting(calibrationKey(c.id)));
    setMicProfile({ talkMode: chosen.talkMode, voiceLevel: calibrated?.voiceLevel });
    const known = parseLearned(await store.getSetting(learnedKey(c.id)));
    setLearned(known);
    // A test session Dad switched on: this session's turns go to his proxy's log (speech/testLog.ts).
    const test = parseSwitch(await store.getSetting(TEST_SESSION_KEY));
    if (test.armed) {
      // Only this one session: the switch goes off now, even if the app is closed before the end.
      await store.setSetting(TEST_SESSION_KEY, JSON.stringify({ armed: false, audio: test.audio }));
      startTestSession({
        childName: c.name,
        audio: test.audio,
        meta: { platform: Platform.OS, os: String(Platform.Version), age: c.age, talkMode: chosen.talkMode, listenBack: chosen.listenBack, voiceLevel: calibrated?.voiceLevel ?? null, learnedPhrases: Object.keys(known).length },
      });
    }
    // Each child's own volumes (NFR-10).
    setVoiceVolume(chosen.voiceVolume);
    setMusicVolume(chosen.musicVolume);
    setOutfit(worn);
    setChild(c);
    setProgress(prog);
    setCoins(wallet);
    const next = nextScene(units, played);
    practised.current = [];
    sessionStart.current = Date.now();
    warmedUp.current = false;
    setScreen({ name: 'welcome', text: greeting(c.name, last, localDay()), unitId: next.unitId, sceneId: next.sceneId, album: buildAlbum(units, journey.stops, played) });
  };

  /** "Juntos": the two children pick a game for two (FR-24, FR-25), with words from units they've both reached. */
  const together = async (pair: [StoredProfile, StoredProfile]) => {
    if (!store) return;
    const reached = await Promise.all(pair.map(async (p) => getUnit(nextScene(units, await store.scenesPlayed(p.id)).unitId).unit));
    // Loud enough for whichever of them needs it louder (NFR-10).
    const both = await Promise.all(pair.map(async (p) => readSettings(await store.getSetting(settingsKey(p.id)), p.age, guiLines.session.aimMinutes)));
    setVoiceVolume(Math.max(...both.map((s) => s.voiceVolume)));
    // Tapping if either of them taps, and listening for the quieter voice.
    const levels = (await Promise.all(pair.map(async (p) => parseCalibration(await store.getSetting(calibrationKey(p.id)))?.voiceLevel))).filter((v): v is number => !!v);
    setMicProfile({ talkMode: both.some((s) => s.talkMode === 'tap') ? 'tap' : 'hold', voiceLevel: levels.length === 2 ? Math.min(...levels) : undefined });
    setScreen({ name: 'together', pair, reachedUnit: Math.min(...reached) });
  };

  /** Into the episode: the warm-up first, if anything is due and it hasn't been done this session (FR-15). */
  const startEpisode = (unitId: string, sceneId: string) => {
    if (!child) return;
    const beats = warmedUp.current ? [] : buildWarmup([...units, familyPhrases()], progress, localDay(), child, guiLines.warmup.intro, guiLines.warmup.introEn, familyPhrases());
    warmedUp.current = true;
    setScreen(beats.length ? { name: 'warmup', unitId, sceneId, beats } : { name: 'scene', unitId, sceneId });
  };

  /** "Mais uma": straight into the next scene (FR-16, no lock-out). */
  const oneMore = async () => {
    if (!store || !child) return;
    const next = nextScene(units, await store.scenesPlayed(child.id));
    practised.current = [];
    setPostcard(null);
    startEpisode(next.unitId, next.sceneId);
  };

  const showAlbum = async (back: Screen) => {
    if (!store || !child) return;
    setScreen({ name: 'album', album: buildAlbum(units, journey.stops, await store.scenesPlayed(child.id)), back });
  };

  const onTurn = (sceneId: string) => (t: TurnLog) => {
    if (!store || !child) return;
    setCoins((c) => c + COINS_PER_TURN);
    practised.current.push(t.phraseId);
    store
      .recordTurn({ childId: child.id, unitId: t.unitId, sceneId, beatId: t.beatId, phraseId: t.phraseId, startRung: t.startRung, outcome: t.outcome, day: localDay(), coins: COINS_PER_TURN })
      .then((updated) => setProgress((prev) => ({ ...prev, [updated.phraseId]: updated })))
      .catch((e) => console.error('Could not save the turn', e));
  };

  const onSceneFinished = async (unitId: string, sceneId: string) => {
    if (!store || !child) return;
    const before = buildAlbum(units, journey.stops, await store.scenesPlayed(child.id));
    await store.finishScene(child.id, unitId, sceneId, localDay());
    const after = buildAlbum(units, journey.stops, await store.scenesPlayed(child.id));
    // A new postcard for the album, and maybe a full stop that opens the next one (FR-21).
    const stopNow = after.find((st) => st.unitId === unitId);
    const card = stopNow?.postcards.find((p) => p.sceneId === sceneId);
    const wasNew = !before.find((st) => st.unitId === unitId)?.postcards.find((p) => p.sceneId === sceneId)?.got;
    setPostcard(stopNow && card && wasNew ? { card, stamp: stopNow.stop.emoji, newStop: stopNow.state === 'done' } : null);
    const unit = getUnit(unitId);
    const given = await store.missionsGiven(child.id, unitId);
    const mission = nextMission(unit, given.map((m) => m.missionId), child.age, practised.current);
    const row = await store.createMission(child.id, unitId, mission.id);
    const missionScreen: Screen = { name: 'mission', unitId, mission, rowId: row.id };
    // Treino first: the scene's phrases again, quick-fire, before the mission.
    const treino = buildPractice(units, unit, sceneId, child, progress, localDay(), { line: guiLines.practice.intro, en: guiLines.practice.introEn });
    setScreen(treino.length ? { name: 'practice', unitId, sceneId, beats: treino, next: missionScreen } : missionScreen);
  };

  const doneScreen = (): Screen => ({ name: 'done', sleepy: isSleepy(sessionStart.current, Date.now(), settings.sessionMinutes) });

  /** A word from "Como se diz?" said back in Portuguese: it counts like a turn (FR-11). */
  const onWordLearned = () => {
    if (!store || !child) return;
    setCoins((c) => c + COINS_PER_TURN);
    store.addCoins(child.id, COINS_PER_TURN).catch((e) => console.error('Could not save the coins', e));
  };

  const backToStart = async () => {
    void stopVoice();
    // A test session ends with the session, and the switch goes off again.
    void endTestSession('back to start').then(async (summary) => {
      if (!summary || !store) return;
      await store.setSetting(LAST_TEST_SESSION_KEY, JSON.stringify(summary));
    });
    pauseMusic();
    setVoiceVolume(1);
    setMicProfile({ talkMode: 'hold' });
    setChild(null);
    setScreen({ name: 'pick' });
    if (store) await refreshProfiles(store);
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar hidden />
      {child ? (
        <View style={styles.coins} accessibilityLabel={`${coins} coins`}>
          <Text style={styles.coinsText}>{coins} moedas</Text>
        </View>
      ) : null}

      {/* Back to "Quem vai jogar?" from the game screens; the scene draws its own in its top bar. */}
      {(screen.name === 'welcome' || screen.name === 'mission') && (
        <View style={styles.back}>
          <BackButton onPress={() => void backToStart()} />
        </View>
      )}

      {screen.name === 'loading' && (
        <View style={styles.done}>
          <ActivityIndicator size="large" color={colors.blue} />
        </View>
      )}

      {screen.name === 'store-error' && (
        <View style={styles.done}>
          <Text style={styles.doneTitle}>Ups!</Text>
          {/* For the parent, so in English. In a browser this nearly always means a second tab. */}
          <Text style={[styles.doneText, { maxWidth: 640, textAlign: 'center' }]}>
            Fala Comigo couldn't open its saved progress. If it's open in another tab or window, close that one, then try again.
          </Text>
          {/* In a browser, expo-sqlite can't recover inside the same page after a failed open, so start the page again. */}
          <BigButton label="↻ Tentar outra vez" onPress={Platform.OS === 'web' ? () => window.location.reload() : start} accessibilityLabel="Try again" />
        </View>
      )}

      {screen.name === 'pick' && <ProfilePicker profiles={profiles} details={stops} onPick={pick} onParent={() => setScreen({ name: 'parent' })} onPair={(pair) => void together(pair)} />}

      {screen.name === 'together' && (
        <TogetherScreen
          pair={screen.pair}
          onChoose={(g) => setScreen(g === 'guess' ? { name: 'guess', pair: screen.pair, reachedUnit: screen.reachedUnit } : { name: 'story', pair: screen.pair })}
          onExit={() => void backToStart()}
        />
      )}

      {screen.name === 'story' && store && <StoryScreen store={store} pair={screen.pair} recognizer={recognizer} onExit={() => void backToStart()} />}

      {screen.name === 'guess' && store && (
        <GuessScreen store={store} pair={screen.pair} reachedUnit={screen.reachedUnit} recognizer={recognizer} onExit={() => void backToStart()} />
      )}

      {screen.name === 'parent' && store && (
        <ParentZone store={store} profiles={profiles} recognizer={recognizer} smartRepliesAvailable={!!smartReplies} onProfilesChanged={() => void refreshProfiles(store)} onExit={() => void backToStart()} />
      )}

      {screen.name === 'welcome' && (
        <WelcomeScreen
          text={screen.text}
          stopName={getUnit(screen.unitId).stop.name}
          album={screen.album}
          wear={wear}
          onShop={() => setScreen({ name: 'shop', back: screen })}
          onAlbum={() => void showAlbum(screen)}
          onStart={() => startEpisode(screen.unitId, screen.sceneId)}
        />
      )}

      {screen.name === 'warmup' && child && (
        <SceneScreen
          key={`${child.id}/warmup`}
          unit={getUnit(screen.unitId)}
          sceneId={screen.sceneId}
          beats={screen.beats}
          title={guiLines.warmup.title}
          child={child}
          recognizer={recognizer}
          progress={progress}
          onTurn={onTurn('warmup')}
          onFinished={() => setScreen({ name: 'scene', unitId: screen.unitId, sceneId: screen.sceneId })}
          onExit={() => void backToStart()}
          onWordLearned={onWordLearned}
          settings={settings}
          wear={wear}
          smartReplies={smartOn ? smartReplies : null}
          learned={learned}
          onLearn={onLearn}
        />
      )}

      {screen.name === 'practice' && child && (
        <SceneScreen
          key={`${child.id}/treino/${screen.sceneId}`}
          unit={getUnit(screen.unitId)}
          sceneId={screen.sceneId}
          beats={screen.beats}
          title={guiLines.practice.title}
          child={child}
          recognizer={recognizer}
          progress={progress}
          onTurn={onTurn('treino')}
          onFinished={() => setScreen(screen.next)}
          onExit={() => void backToStart()}
          onWordLearned={onWordLearned}
          settings={settings}
          wear={wear}
          smartReplies={null}
          learned={learned}
          onLearn={onLearn}
        />
      )}

      {screen.name === 'scene' && child && (
        <SceneScreen
          key={`${child.id}/${screen.unitId}/${screen.sceneId}`}
          unit={getUnit(screen.unitId)}
          sceneId={screen.sceneId}
          child={child}
          recognizer={recognizer}
          progress={progress}
          onTurn={onTurn(screen.sceneId)}
          onFinished={() => void onSceneFinished(screen.unitId, screen.sceneId)}
          onExit={() => void backToStart()}
          onWordLearned={onWordLearned}
          settings={settings}
          wear={wear}
          smartReplies={smartOn ? smartReplies : null}
          learned={learned}
          onLearn={onLearn}
        />
      )}

      {screen.name === 'mission' && child && (
        <MissionScreen
          unitId={screen.unitId}
          mission={screen.mission}
          child={child}
          onApproved={async (stars) => {
            if (store) {
              await store.approveMission(screen.rowId, stars, coinsForStars(stars));
              setCoins(await store.getCoins(child.id));
            }
            setScreen(doneScreen());
          }}
          wear={wear}
          onLater={() => {
            setScreen(doneScreen());
          }}
        />
      )}

      {screen.name === 'shop' && store && child && (
        <ShopScreen
          store={store}
          child={child}
          coins={coins}
          outfit={outfit}
          recognizer={recognizer}
          onCoins={setCoins}
          onOutfit={setOutfit}
          onExit={() => setScreen(screen.back)}
        />
      )}

      {screen.name === 'done' && (
        <DoneScreen
          coins={coins}
          sleepy={screen.sleepy}
          postcard={postcard}
          wear={wear}
          onMore={() => void oneMore()}
          onAlbum={() => {
            setPostcard(null);
            void showAlbum({ name: 'done', sleepy: screen.sleepy });
          }}
          onShop={() => {
            setPostcard(null);
            setScreen({ name: 'shop', back: { name: 'done', sleepy: screen.sleepy } });
          }}
          onHome={() => void backToStart()}
        />
      )}

      {screen.name === 'album' && <AlbumScreen album={screen.album} onExit={() => setScreen(screen.back)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.cream },
  back: { position: 'absolute', left: 24, top: 20, zIndex: 10 },
  coins: { position: 'absolute', right: 24, top: 20, zIndex: 10, backgroundColor: colors.white, borderWidth: 3, borderColor: colors.ink, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 6 },
  coinsText: { fontSize: 20, fontWeight: '800', color: colors.ink },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  doneTitle: { fontSize: 56, fontWeight: '900', color: colors.blue },
  doneText: { fontSize: 22, fontWeight: '700', color: colors.ink },
});
