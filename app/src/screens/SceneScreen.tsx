import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ChildProfile, Unit } from '../content/types';
import { getUnit, guiLines, sounds, units } from '../content';
import { troubleWord, type WordHelp } from '../engine/pronounce';
import { Truque } from './Truque';
import { playChildAudio } from '../audio/listenBack';
import type { ChildSettings } from '../settings/childSettings';
import { saidInEnglish, wordsUpTo, type Word } from '../engine/comoSeDiz';
import { ComoSeDiz } from './ComoSeDiz';
import { buildScene, type PlayableBeat } from '../engine/scene';
import { fill } from '../engine/template';
import { closeness, matchAnswer } from '../engine/match';
import { heardInstead } from '../engine/slots';
import { withLearned, type Learned, type LearnHow } from '../engine/learned';
import { logEntry, testSessionAudio } from '../speech/testLog';
import { micProfile } from '../speech/profile';
import type { MatchTarget } from '../engine/match';
import type { MicState } from '../speech/useHoldToTalk';
import type { SmartReplies } from '../speech/smartReply';
import { applyAttempt, applyOfflineAttempt, ladderOutcome, newTurn, parentOverride, type TurnState } from '../engine/turn';
import { startRungFor, type Outcome, type PhraseProgress } from '../engine/ladder';
import type { Listening, RecognitionResult, SpeechRecognizer } from '../speech/types';
import { MAX_LISTEN_MS } from '../speech/pcm';
import { clipKey, phraseClipFile } from '../audio/clips';
import { play, sayAs, saySlowly, sourceFor, stop } from '../audio/voice';
import { COINS_PER_TURN } from '../engine/rewards';
import type { Wear } from '../engine/shop';
import { StubRecognizer } from '../speech/stub';
import { BigButton } from '../ui/BigButton';
import { Gui } from '../ui/Gui';
import { MicButton } from '../ui/MicButton';
import { Tap } from '../ui/Tap';
import { Lean } from '../ui/Thinking';
import { BackButton } from '../ui/BackButton';
import { Character } from '../ui/Character';
import { placeFor, Scenery, Trampoline } from '../ui/Scenery';
import { useNative } from '../ui/motion';
import { emojiFor, pictureNames, whereFor } from '../ui/pictures';
import { canDrawWhere, Drawing, hasDrawing, WhereDrawing } from '../ui/drawings/Drawing';
import { WherePicture } from '../ui/WherePicture';
import type { WherePlace } from '../ui/drawings/things';
import { colors, radius } from '../ui/theme';

export interface TurnLog {
  /** The unit the phrase belongs to (a warm-up mixes units). */
  unitId: string;
  beatId: string;
  phraseId: string;
  startRung: number;
  /** How the turn counts on the support ladder. */
  outcome: Outcome;
  turnOutcome: TurnState['outcome'];
}

interface Props {
  unit: Unit;
  /** The scene to play. With `beats`, only its scenery is used. */
  sceneId: string;
  /** Beats built elsewhere, e.g. the warm-up (FR-15), instead of the scene's own. */
  beats?: PlayableBeat[];
  /** Shown instead of the scene's title. */
  title?: string;
  child: ChildProfile;
  recognizer: SpeechRecognizer;
  /** The child's ladder progress, to pick how much support each phrase gets. */
  progress: Record<string, PhraseProgress>;
  /** Called as soon as each spoken turn ends, so it can be saved straight away (NFR-08). */
  onTurn: (t: TurnLog) => void;
  onFinished: () => void;
  /** Back to the profile screen. */
  onExit: () => void;
  /** What Gui is wearing from his shop. */
  wear?: Wear;
  /** Smart replies for off-script answers, when Dad has turned them on. */
  smartReplies?: SmartReplies | null;
  /** A word from "Como se diz?" said back in Portuguese (FR-11). */
  onWordLearned?: () => void;
  /** Dad's settings for this child (FR-29). */
  settings?: ChildSettings;
  /** What the speech service hears when this child says phrases right (engine/learned.ts). */
  learned?: Learned;
  /** A confirmed answer the game didn't take straight away, to learn from. */
  onLearn?: (say: string, transcript: string, how: LearnHow, target: MatchTarget) => void;
}

/**
 * One scene, beat by beat (FR-03: speaking is the only way forward).
 * With the stub recogniser, a developer panel at the bottom stands in for the microphone.
 */
export function SceneScreen({ unit, sceneId, beats: given, title, child, recognizer, progress, onTurn, onFinished, onExit, wear, smartReplies, onWordLearned, settings, learned, onLearn }: Props) {
  const beats = useMemo(() => given ?? buildScene(unit, sceneId, child), [given, unit, sceneId, child]);
  useEffect(() => logEntry({ kind: 'scene', unit: unit.id, scene: sceneId, title: title ?? null, beats: beats.length }), [unit.id, sceneId]);
  const [index, setIndex] = useState(0);
  const [turn, setTurn] = useState<TurnState>(newTurn());
  const [mic, setMic] = useState<MicState>('idle');
  const [level, setLevel] = useState(0);
  const listening = useRef<Listening | null>(null);
  const holding = useRef(false);
  /** Development builds only: what the recogniser returned, to diagnose recognition problems. */
  const [devHeard, setDevHeard] = useState<string | null>(null);
  /** Who is speaking right now, so their mouth moves. */
  const [talker, setTalker] = useState<string | null>(null);
  const talk = async (speaker: string, text: string) => {
    setTalker(speaker);
    try {
      await sayAs(speaker, text);
    } finally {
      setTalker((t) => (t === speaker ? null : t));
    }
  };
  const scene = unit.scenes.find((sc) => sc.id === sceneId);
  const place = placeFor(scene?.setting);
  // Each new line slides gently into the bubble.
  const [lineIn] = useState(() => new Animated.Value(1));
  useEffect(() => {
    lineIn.setValue(0);
    Animated.timing(lineIn, { toValue: 1, duration: 350, easing: Easing.out(Easing.quad), useNativeDriver: useNative }).start();
  }, [index, lineIn]);
  // "Boa! +10" pops in when a spoken turn ends.
  const [reward] = useState(() => new Animated.Value(0));
  const [feedback, setFeedback] = useState<string | null>(null);
  /** The character's reply to the answer the child gave last (open questions have several, FR-10). */
  const reply = useRef<string | null>(null);
  const [devText, setDevText] = useState('');
  /** "Como se diz?" is open (FR-11), with the English word already heard if the child said one in the scene. */
  const [asking, setAsking] = useState<{ word: Word | null } | null>(null);
  const words = useMemo(() => wordsUpTo(units, unit.id), [unit.id]);
  /** What was heard on each try of this beat, to find a word the child is stuck on. */
  const tries = useRef<string[]>([]);
  /** Smart replies in this beat: after two, it's back to the script, so a turn can't go on forever. */
  const smartReplied = useRef(0);
  /** Help with that word ("Truque!"), when it's showing. */
  const [truque, setTruque] = useState<WordHelp | null>(null);

  const beat = beats[index];
  const where = whereFor(beat.image);
  const beatUnit = beat.unitId === unit.id ? unit : getUnit(beat.unitId);
  const isStub = recognizer instanceof StubRecognizer;
  const startRung = beat.phrase ? startRungFor(beat.phrase.startRung, child.age) : 1;
  const rung = beat.phrase ? progress[beat.phrase.id]?.rung ?? startRung : 1;

  /** The model phrase in Dad's voice if he's recorded it, otherwise text-to-speech (FR-05). */
  const playModel = () => {
    if (!beat.phrase || !beat.modelText) return Promise.resolve();
    const source = beat.ownModel
      ? ({ kind: 'tts', text: beat.modelText } as const)
      : sourceFor(clipKey(beatUnit.id, phraseClipFile(beat.phrase, child)), beat.modelText);
    return play(source);
  };

  // Gui says every line out loud, so the 6-year-old never needs to read (NFR-03).
  // On the Echo rung the child hears the phrase straight after, to copy it.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await talk(beat.speaker, beat.lineSpoken ?? beat.line);
      if (!cancelled && beat.phrase && rung === 1) await playModel();
    })();
    return () => {
      cancelled = true;
    };
    // Only when a new beat starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(() => () => void stop(), []);

  /** The recast and nudges come from whoever is talking in this beat. */
  const say = (text: string) => {
    setFeedback(text);
    void talk(beat.speaker, text);
  };
  const known = beat.speaker === 'gui' ? null : beatUnit.characters?.[beat.speaker];
  // A character can be the family's own granny or grandad (FR-28): "{Granny}" becomes "Avó Rosa".
  const character = known ? { ...known, name: fill(known.name, child), role: known.role && fill(known.role, child) } : null;

  const advance = () => {
    void stop();
    setFeedback(null);
    setTurn(newTurn());
    reply.current = null;
    tries.current = [];
    smartReplied.current = 0;
    if (index + 1 >= beats.length) onFinished();
    else setIndex(index + 1);
  };

  const finishTurn = (t: TurnState) => {
    if (!beat.phrase) return;
    onTurn({ unitId: beat.unitId, beatId: beat.id, phraseId: beat.phrase.id, startRung, outcome: ladderOutcome(t.outcome), turnOutcome: t.outcome });
    reward.setValue(0);
    Animated.spring(reward, { toValue: 1, friction: 5, tension: 120, useNativeDriver: useNative }).start();
    // Gui always answers with the correct form (a recast), whether the child got it exactly or nearly (FR-10).
    say(reply.current ?? beat.recast ?? (t.outcome === 'got-it' ? 'Boa!' : beat.modelText) ?? 'Boa!');
  };

  /** Hold-to-talk (FR-06): listening starts when the button goes down and ends on release, a pause, or 6 seconds. */
  const startListening = async () => {
    holding.current = true;
    if (!beat.target || !beat.modelText || turn.done || listening.current) return;
    await stop();
    if (!holding.current) {
      // A quick tap, not a hold.
      say('Segura e fala!');
      return;
    }
    const l = recognizer.listen({ locale: 'pt-PT', expectedText: beat.modelText, maxDurationMs: MAX_LISTEN_MS, keepAudio: settings?.listenBack || testSessionAudio() }, setLevel);
    listening.current = l;
    setMic('starting');
    void l.started.then(() => setMic((m) => (m === 'starting' ? 'listening' : m)));
    // The character leans in from the moment the child stops, while the answer is on its way (NFR-12).
    void l.ended.then(() => setMic((m) => (m === 'listening' || m === 'starting' ? 'thinking' : m)));
    let heard: RecognitionResult;
    try {
      heard = await l.result;
    } catch (e) {
      // The microphone didn't start (no permission, or none available). Don't count it as a try:
      // say so plainly for the grown-up, and the parent override still works.
      console.warn('Microphone unavailable', e);
      logEntry({ kind: 'mic-error', beat: `${beat.unitId}/${sceneId}/${beat.id}`, error: String(e) });
      listening.current = null;
      setMic('idle');
      setLevel(0);
      setFeedback('🎤 O microfone não está a funcionar. (The microphone isn\'t working: check the permission.)');
      return;
    }
    listening.current = null;
    setMic('idle');
    setLevel(0);
    // The microphone delivered nothing at all, not even the room: that's the tablet, not the child, so it isn't a try.
    if (heard.levels?.chunks === 0 && !heard.offline) {
      logEntry({ kind: 'mic-silent-turn', beat: `${beat.unitId}/${sceneId}/${beat.id}`, timing: heard.timing });
      if (__DEV__) setDevHeard('mic: no sound at all came in (not counted as a try)');
      say(guiLines.turn.again);
      return;
    }
    if (__DEV__) {
      const lv = heard.levels;
      const mic = lv ? ` · mic: ${lv.chunks} chunks, peak ${lv.peak.toFixed(3)}, room ${lv.noise.toFixed(3)}` : '';
      setDevHeard(`heard: "${heard.transcript}" · ${(heard.voicedMs / 1000).toFixed(1)} s of voice${heard.offline ? ' · OFFLINE (speech service not reached)' : ''}${mic}`);
    }
    await onHeard(heard);
  };

  const releaseMic = () => {
    holding.current = false;
    if (listening.current) {
      setMic('thinking');
      listening.current.release();
    }
  };

  /** One turn for a test session's log, if Dad switched one on (speech/testLog.ts). */
  const logTurn = (heard: RecognitionResult, r: { result: string; instead: string | null; learnedHelped: boolean; next: TurnState; smart?: { reply: string | null; outcome?: string; ms?: number } }) =>
    logEntry(
      {
        kind: 'turn',
        beat: `${beat.unitId}/${sceneId}/${beat.id}`,
        expected: beat.modelText,
        heard: heard.transcript,
        result: r.result,
        instead: r.instead,
        learnedHelped: r.learnedHelped,
        attempt: r.next.attempts,
        outcome: r.next.outcome,
        done: r.next.done,
        voicedMs: heard.voicedMs,
        waitMs: heard.waitMs,
        offline: !!heard.offline,
        levels: heard.levels,
        timing: heard.timing,
        talkMode: micProfile().talkMode,
        voiceLevel: micProfile().voiceLevel ?? null,
        smart: r.smart ?? null,
      },
      heard.audio,
    );

  const onHeard = async (heard: RecognitionResult) => {
    if (!beat.target) return;
    let next: TurnState;
    if (heard.offline) {
      next = applyOfflineAttempt(turn, heard.voicedMs);
      logTurn(heard, { result: 'offline', instead: null, learnedHelped: false, next });
    }
    else {
      tries.current.push(heard.transcript);
      const matched = matchAnswer(heard.transcript, withLearned(beat.answers, learned ?? {}, beat.modelText), child.age);
      let result = matched.result;
      const learnedHelped = result === 'got-it' && !!learned && matchAnswer(heard.transcript, beat.answers, child.age).result !== 'got-it';
      // Just an English word from the list ("water!"): that's "Como se diz?", and the try doesn't count (FR-11).
      const english = result === 'got-it' ? null : saidInEnglish(heard.transcript, words);
      if (english) {
        setAsking({ word: english });
        return;
      }
      reply.current = matched.answer.recast;
      // The phrase with their own name or age in it ("Chamo-me João"): that's right, and Gui answers what they said.
      const instead = result === 'got-it' || !beat.templates ? null : heardInstead(heard.transcript, beat.templates, child, child.age);
      if (instead) {
        result = 'got-it';
        reply.current = instead.recast;
      }
      // Something real the script doesn't cover ("Estou cansado"): Gui may answer it with a smart reply. It counts
      // as a near miss, so the phrase still gets practised; if the reply doesn't come, the script carries on.
      // Only when it's off the script: a near miss of the phrase itself ("Chamo Ana") keeps Gui's recast, so the child
      // hears it said right.
      let smartLog: { reply: string | null; outcome?: string; ms?: number } | undefined;
      const offScript = result === 'not-heard' || closeness(heard.transcript, matched.answer.target, child.age) < 0.5;
      if (result !== 'got-it' && offScript && beat.freeReply && smartReplies && smartReplied.current < 2 && heard.transcript.trim() && beat.modelText) {
        setMic('thinking');
        const smart = await smartReplies.ask({ question: beat.line, expected: beat.modelText, heard: heard.transcript, age: child.age }, child.name);
        setMic('idle');
        smartLog = { reply: smart, ...smartReplies.last };
        if (smart) {
          // Gui answers what they said, then it's back to the phrase: a smart reply never skips the practice, and it
          // isn't a try either, since they said something real.
          smartReplied.current++;
          logTurn(heard, { result: 'smart', instead: null, learnedHelped: false, next: turn, smart: smartLog });
          setFeedback(smart);
          await talk(beat.speaker, smart);
          say(guiLines.turn.nowSay.replace('{model}', beat.modelText));
          return;
        }
      }
      next = applyAttempt(turn, { result, durationMs: heard.voicedMs });
      logTurn(heard, { result, instead: instead?.value ?? null, learnedHelped, next, smart: smartLog });
      // Taken on the third try: if the speech service keeps hearing this child this way, learn it.
      if (next.outcome === 'accepted-attempt' && beat.modelText && beat.target) onLearn?.(beat.modelText, heard.transcript, 'third-try', beat.target);
    }
    setTurn(next);
    // Listen back (FR-29): the child hears their own turn first, then Gui's reply.
    if (next.done && settings?.listenBack && heard.audio) {
      await talk('gui', guiLines.session.listenBack);
      await playChildAudio(heard.audio);
    }
    if (next.done) finishTurn(next);
    else if (next.playModel) {
      // Stuck on one word two tries running: a trick for that word first, then the whole phrase again.
      const help = troubleWord(beat.modelText ?? '', tries.current.slice(-2), child.age, sounds);
      if (help) {
        setFeedback(`Ouve: ${beat.modelText}`);
        setTruque(help);
        return;
      }
      // After two tries, Gui plays the model and the next try with any real speech counts (FR-09).
      setFeedback(`Ouve: ${beat.modelText}`);
      await talk('gui', 'Ouve!');
      await playModel();
    } else say(guiLines.turn.again);
  };

  const override = () => {
    if (!beat.phrase || turn.done) return;
    const next = parentOverride(turn);
    logEntry({ kind: 'override', beat: `${beat.unitId}/${sceneId}/${beat.id}`, expected: beat.modelText, tries: tries.current });
    // Dad heard it right, so what the speech service heard last time was this child saying it.
    const last = [...tries.current].reverse().find((t) => t.trim());
    if (last && beat.modelText && beat.target) onLearn?.(beat.modelText, last, 'override', beat.target);
    setTurn(next);
    finishTurn(next);
  };

  const simulate = async (transcript: string) => {
    if (!beat.modelText || turn.done) return;
    (recognizer as StubRecognizer).willHear(transcript);
    await stop();
    const l = recognizer.listen({ locale: 'pt-PT', expectedText: beat.modelText, maxDurationMs: MAX_LISTEN_MS });
    l.release();
    // Thinking while the stub "sends", as with a real microphone.
    setMic('thinking');
    const heard = await l.result;
    setMic('idle');
    await onHeard(heard);
  };

  return (
    <View style={styles.screen}>
      <Scenery setting={scene?.setting} />
      <View style={styles.top}>
        <BackButton
          onPress={() => {
            void stop();
            onExit();
          }}
        />
        <Text style={[styles.sceneTitle, place.evening && ['garden', 'porto', 'coimbra'].includes(place.kind) ? { color: colors.white } : null]}>{title ?? scene?.title}</Text>
        <View style={styles.dots} accessibilityLabel={`Turn ${index + 1} of ${beats.length}`}>
          {beats.map((b, i) => (
            <View key={b.id} style={[styles.dot, i < index && { backgroundColor: colors.teal }, i === index && { backgroundColor: colors.terracottaLight }]} />
          ))}
        </View>
      </View>

      <View style={styles.stage}>
        {/* Hidden parent override (FR-12): long-press Gui. */}
        <Tap onLongPress={override} delayLongPress={1200} accessibilityLabel={character?.name ?? 'Gui'}>
          {character ? (
            <Lean on={mic === 'thinking'}>
              <Character info={character} talking={talker === beat.speaker} />
            </Lean>
          ) : (
            <View style={{ alignItems: 'center' }}>
              <Lean on={mic === 'thinking'}>
                <Gui size={240} happy={turn.done} talking={talker === 'gui'} wear={wear} />
              </Lean>
              {place.props.has('trampoline') ? <View style={{ marginTop: -36 }}><Trampoline width={260} /></View> : null}
            </View>
          )}
        </Tap>
        <Animated.View style={[styles.bubble, { opacity: lineIn, transform: [{ translateY: lineIn.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}>
          <Text style={styles.line}>{turn.done && feedback ? feedback : beat.line}</Text>
          {(settings ? settings.subtitles : child.age === 8) && beat.lineEn && !turn.done ? <Text style={styles.lineEn}>{beat.lineEn}</Text> : null}
          {!turn.done && feedback ? <Text style={styles.nudge}>{feedback}</Text> : null}
          {__DEV__ && devHeard ? <Text style={styles.devHeard}>{devHeard}</Text> : null}
          {where ? (
            <View style={styles.pictures} accessibilityElementsHidden>
              <View style={[styles.picture, styles.wherePicture]}>
                {canDrawWhere(where.thing, where.where, where.place) ? (
                  <WhereDrawing thing={where.thing} where={where.where} place={where.place as WherePlace} size={124} />
                ) : (
                  <WherePicture thing={emojiFor(where.thing)} where={where.where} place={emojiFor(where.place)} size={124} />
                )}
              </View>
            </View>
          ) : pictureNames(beat.image).length ? (
            <View style={styles.pictures} accessibilityElementsHidden>
              {pictureNames(beat.image).map((n, i) => (
                <View key={i} style={styles.picture}>
                  {hasDrawing(n) ? <Drawing name={n} size={76} /> : <Text style={styles.pictureText}>{emojiFor(n)}</Text>}
                </View>
              ))}
            </View>
          ) : null}
          {turn.done && beat.phrase ? (
            <Animated.View style={[styles.reward, { transform: [{ scale: reward }] }]}>
              <Text style={styles.rewardBoa}>Boa!</Text>
              <View style={styles.rewardCoins}>
                <Text style={styles.rewardCoinsText}>🪙 +{COINS_PER_TURN}</Text>
              </View>
            </Animated.View>
          ) : null}
        </Animated.View>
      </View>

      <View style={styles.bottom}>
        {beat.phrase && !turn.done ? (
          <>
            <View style={styles.hint}>
              <Text style={styles.hintLabel}>DIZ ASSIM</Text>
              <Text style={styles.hintText}>{hintFor(beat.modelText ?? '', rung, turn.playModel)}</Text>
            </View>
            <Tap accessibilityRole="button" accessibilityLabel="How do you say it?" onPress={() => { void stop(); setAsking({ word: null }); }} style={styles.ask} disabled={mic !== 'idle'}>
              <Text style={styles.askText}>{guiLines.comoSeDiz.button}</Text>
            </Tap>
            {rung <= 3 || turn.playModel ? (
              <>
                <Tap accessibilityRole="button" accessibilityLabel="Listen" onPress={() => void playModel()} style={styles.listen}>
                  <Text style={styles.listenText}>🔊</Text>
                </Tap>
                <Tap accessibilityRole="button" accessibilityLabel="Listen slowly" onPress={() => void saySlowly(beat.modelText ?? '')} style={styles.listen}>
                  <Text style={styles.listenText}>🐢</Text>
                </Tap>
              </>
            ) : null}
            <MicButton mic={mic} level={level} disabled={isStub} onPressIn={() => void startListening()} onPressOut={releaseMic} />
          </>
        ) : (
          <BigButton label={index + 1 >= beats.length ? 'Fim! ★' : 'Continuar ▶'} variant="blue" onPress={advance} />
        )}
      </View>

      {truque ? (
        <Truque
          help={truque}
          wear={wear}
          onDone={() => {
            setTruque(null);
            void playModel();
          }}
        />
      ) : null}

      {asking ? (
        <ComoSeDiz
          recognizer={recognizer}
          words={words}
          age={child.age}
          word={asking.word}
          wear={wear}
          onLearned={() => onWordLearned?.()}
          onClose={() => {
            void stop();
            setAsking(null);
          }}
        />
      ) : null}

      {isStub && beat.phrase && !turn.done && !asking && !truque ? (
        <View style={styles.dev}>
          <Text style={styles.devLabel}>DEV · stub microphone</Text>
          <BigButton label="Say it right" variant="secondary" onPress={() => void simulate(beat.modelText ?? '')} />
          <BigButton label="Nearly" variant="secondary" onPress={() => void simulate(beat.target?.keywords.find((k) => !k.includes('{')) ?? '')} />
          <BigButton label="Silence" variant="secondary" onPress={() => void simulate('')} />
          <TextInput value={devText} onChangeText={setDevText} placeholder="or type what was said" style={styles.devInput} onSubmitEditing={() => void simulate(devText)} />
        </View>
      ) : null}
    </View>
  );
}

/** Show more or less of the phrase depending on the rung (support ladder, design doc §3). */
function hintFor(model: string, rung: number, playModel: boolean): string {
  if (playModel || rung <= 2) return model;
  const words = model.split(' ');
  if (rung === 3) {
    // Fill the gap: the start of the phrase, with the end left for the child. A one-word phrase shows its first letters.
    if (words.length === 1) return `${model.slice(0, Math.min(2, Math.ceil(model.length / 3)))}…`;
    return `${words.slice(0, words.length - 1).join(' ')} …`;
  }
  return '…';
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingLeft: 24, paddingRight: 220, paddingTop: 20 },
  sceneTitle: { fontSize: 22, fontWeight: '800', color: colors.ink },
  dots: { flexDirection: 'row', gap: 10 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 3, borderColor: colors.ink, backgroundColor: colors.white },
  // Characters stand on the ground at the bottom of the stage; the speech bubble stays centred beside them.
  stage: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 32, paddingBottom: 4 },
  bubble: { alignSelf: 'center', maxWidth: 520, padding: 24, backgroundColor: colors.white, borderWidth: 4, borderColor: colors.ink, borderRadius: radius.lg, gap: 8 },
  line: { fontSize: 40, fontWeight: '800', color: colors.ink },
  lineEn: { fontSize: 18, fontWeight: '700', color: colors.inkSoft },
  devHeard: { fontSize: 13, fontWeight: '700', color: colors.inkSoft, fontFamily: 'monospace' },
  nudge: { fontSize: 22, fontWeight: '800', color: colors.terracotta },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 24, paddingHorizontal: 32, paddingBottom: 24, paddingTop: 20 },
  hint: { flex: 1, backgroundColor: colors.white, borderWidth: 4, borderColor: colors.ink, borderRadius: radius.lg, padding: 16 },
  hintLabel: { fontSize: 14, fontWeight: '800', color: colors.inkSoft, letterSpacing: 1 },
  hintText: { fontSize: 34, fontWeight: '800', color: colors.ink },
  reward: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  rewardBoa: { fontSize: 40, fontWeight: '900', color: colors.terracotta },
  rewardCoins: { backgroundColor: colors.sun, borderWidth: 3, borderColor: colors.ink, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 4, transform: [{ rotate: '-4deg' }] },
  rewardCoinsText: { fontSize: 22, fontWeight: '900', color: colors.ink },
  character: { width: 240, alignItems: 'center', gap: 8 },
  characterFace: { width: 190, height: 190, borderRadius: 95, borderWidth: 4, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  characterEmoji: { fontSize: 110 },
  characterName: { fontSize: 24, fontWeight: '900', color: colors.ink, backgroundColor: colors.white, borderWidth: 3, borderColor: colors.ink, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 2, overflow: 'hidden' },
  pictures: { flexDirection: 'row', gap: 12, marginTop: 8 },
  wherePicture: { width: 140, height: 140 },
  picture: { width: 88, height: 88, borderRadius: 18, borderWidth: 3, borderColor: colors.ink, backgroundColor: colors.cream, alignItems: 'center', justifyContent: 'center' },
  pictureText: { fontSize: 52 },
  ask: { minHeight: 60, maxWidth: 130, paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.blueTint, borderWidth: 4, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  askText: { fontSize: 18, fontWeight: '900', color: colors.blueDark, textAlign: 'center' },
  listen: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.white, borderWidth: 4, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  listenText: { fontSize: 36 },
  dev: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: '#FFF3CD', borderTopWidth: 2, borderColor: colors.ink },
  devLabel: { fontSize: 12, fontWeight: '800', color: colors.ink },
  devInput: { flex: 1, minHeight: 48, borderWidth: 2, borderColor: colors.ink, borderRadius: 10, paddingHorizontal: 12, backgroundColor: colors.white },
});
