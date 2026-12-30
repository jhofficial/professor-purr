/**
 * ============================================================================
 * PROFESSOR PURR — EDITABLE CAT PERSONALITIES & DIALOGUE
 * ============================================================================
 *
 * Edit ANY cat's personality tag, bio, favorite vibe, or speech-bubble lines
 * from this single file — no React edits needed.
 *
 * How lookup works (in priority order):
 * 1. `CAT_PERSONALITIES_BY_ID`   — exact override for a specific cat `id`.
 * 2. `CAT_PERSONALITIES_BY_NAME` — lowercase cat name (e.g. `'mochi'`).
 * 3. `CAT_PERSONALITIES_BY_BREED`— default personality for each adoptable breed.
 * 4. `DEFAULT_CAT_PERSONALITY`   — safe fallback if nothing else matches.
 *
 * Tips for safe editing:
 * - Keep lines short (under ~70 chars) so speech bubbles stay compact on mobile.
 * - Change text inside quotes ('...' or "..."). Keep commas and brackets intact.
 * - Add more lines to any array (`idle`, `onFocusStart`, `onFocusComplete`,
 *   `onBossQuest`, `onPet`) and the picker will automatically avoid repeats.
 */

import type { CatBreed } from '../lib/village.ts'

export type CatDialogueCategory =
  | 'idle'
  | 'onFocusStart'
  | 'onFocusComplete'
  | 'onBossQuest'
  | 'onPet'

export type CatDialogueSet = Record<CatDialogueCategory, readonly string[]>

export interface CatPersonality {
  personalityTag: string
  bio: string
  favoriteVibe: string
  dialogue: CatDialogueSet
}

export const MOCHI_PERSONALITY: CatPersonality = {
  personalityTag: 'Cozy Strategist',
  bio: 'Your calm study partner who plans neat checklists and warms up the desk before you even sit down. Swears every tough chapter is easier with steady breathing.',
  favoriteVibe: 'Late-night flashcards & warm tea',
  dialogue: {
    idle: [
      'Tea is warm. Ready when you are.',
      'Small steps still stack up tall.',
      'One tidy task at a time today.',
      'My paws are resting on your checklist.',
    ],
    onFocusStart: [
      'Timer set! Let us keep it steady.',
      'Deep breath. One quiet block together.',
      'Paws on desk. Phones away. Go time!',
      'I will guard the clock while you read.',
    ],
    onFocusComplete: [
      'Nice block! Stretch those shoulders.',
      'You stayed the course. Proud purrs!',
      'That earned a cozy break and fish.',
      'Smooth finish. Check off that box!',
    ],
    onBossQuest: [
      'Boss Quest active! I sharpened my claws.',
      'Big deadline? We chip it piece by piece.',
      'Lock in! Extra fish wait at the end.',
      'Today we put a real dent in this boss.',
    ],
    onPet: [
      'Purr... right behind the ears, please.',
      'Warm headbonk! Back to cozy focus?',
      'Soft blinks just for you.',
      'Ten out of ten scritches, hooman.',
      'Motor running! Thanks for the pets.',
    ],
  },
}

/**
 * Optional exact-ID overrides. Add a Supabase UUID or custom ID key here to
 * give an individual cat its own bespoke personality and lines.
 */
export const CAT_PERSONALITIES_BY_ID: Record<string, CatPersonality> = {}

/**
 * Name-based overrides (keys must be lowercase).
 */
export const CAT_PERSONALITIES_BY_NAME: Record<string, CatPersonality> = {
  mochi: MOCHI_PERSONALITY,
}

/**
 * Default personalities for all 6 adoptable breeds in Professor Purr.
 */
export const CAT_PERSONALITIES_BY_BREED: Record<CatBreed, CatPersonality> = {
  cream: {
    personalityTag: 'Cozy Strategist',
    bio: 'Gentle planner with a knack for calm routines and softly lit study corners. Prefers steady wins over frantic sprints.',
    favoriteVibe: 'Warm blankets, soft lofi & tidy notes',
    dialogue: {
      idle: [
        'A calm desk makes for clear thoughts.',
        'Ready for a gentle focus block?',
        'No rush—just steady progress.',
        'Checking the kettle while you plan.',
      ],
      onFocusStart: [
        'Let us ease right into this session.',
        'Cozy focus mode: engaged.',
        'I will nap quietly while you work.',
        'One calm sprint starts right now.',
      ],
      onFocusComplete: [
        'Clean finish! Sip some water.',
        'That felt smooth. Well done!',
        'Another brick in your village wall.',
        'Warm purrs for a solid session.',
      ],
      onBossQuest: [
        'Steady pace beats the Boss Quest.',
        'Focus on one tiny piece at a time.',
        'Big quest ahead—I am right beside you.',
        'Calm mind, sharp claws. Let us go!',
      ],
      onPet: [
        'Mrrp... that is the cozy spot.',
        'Soft purrs drifting across the desk.',
        'Instant mood boost received.',
        'Thank you for the gentle chin rubs.',
        'You always know how to recharge me.',
      ],
    },
  },
  tuxedo: {
    personalityTag: 'Dapper Perfectionist',
    bio: 'Wears a crisp bow-tie attitude to every study session and appreciates neat margins. Secretly loves goofy victory dances.',
    favoriteVibe: 'Fountain pens, crisp outlines & jazz',
    dialogue: {
      idle: [
        'Desk tidy? Shall we begin properly?',
        'Whiskers combed and schedule ready.',
        'Excellence is mostly just showing up.',
        'Standing by in my finest coat.',
      ],
      onFocusStart: [
        'Clock is ticking. Eyes on the prize.',
        'Let us execute this cleanly.',
        'Straight posture, sharp focus. Begin.',
        'A dignified block of deep work awaits.',
      ],
      onFocusComplete: [
        'Immaculate timing. Bravo, scholar.',
        'Textbook execution from start to finish.',
        'My bow tie nods in deep approval.',
        'Splendid work! Fish well earned.',
      ],
      onBossQuest: [
        'A Boss Quest? How wonderfully dramatic.',
        'Time to show this deadline our manners.',
        'Precision focus. No shortcuts today.',
        'Let us dismantle this quest neatly.',
      ],
      onPet: [
        'Ahem... please mind the bow tie.',
        'I suppose one tiny chin rub is allowed.',
        'Well, alright, you may keep going.',
        'Most dignified purring commencing.',
        'Fine. That was actually wonderful.',
      ],
    },
  },
  calico: {
    personalityTag: 'Chaotic Crammer',
    bio: 'Lives off color-coded sticky notes, sudden bursts of inspiration, and snack breaks. Somehow always pulls it together in style.',
    favoriteVibe: 'Highlighter rainbows & midnight bursts',
    dialogue: {
      idle: [
        'Ooh! Which color pen are we using?',
        'I knocked over zero mugs today. So far.',
        'Zoomies later, flashcards first!',
        'Brain sparkling—point me at a task!',
      ],
      onFocusStart: [
        'Three, two, one—ZOOM into focus!',
        'No tabs! Only vibes and big brains!',
        'Sprint time! Catch me if you can!',
        'Okay okay okay, locking in for real!',
      ],
      onFocusComplete: [
        'BOOM! We crushed that timer flat!',
        'confetti.exe is running in my head!',
        'Did you see how fast that flew?',
        'Treat time! Do a little wiggle!',
      ],
      onBossQuest: [
        'BOSS FIGHT! Cue the dramatic synth!',
        'We are throwing all the sticky notes at it!',
        'Chaotic good focus: MAXIMUM POWER!',
        'This deadline is not ready for us!',
      ],
      onPet: [
        'Hehe, my ears went full airplane!',
        'Purr engine revving to turbo mode!',
        'Bonus chaos energy unlocked!',
        'Bzzzt—purring too fast to stop!',
        'Best pets in the entire village!',
      ],
    },
  },
  ginger: {
    personalityTag: 'Sunny Optimist',
    bio: 'Chases sunbeams across the village plots and believes every fresh timer is a clean slate. Brings warm orange-cat cheer everywhere.',
    favoriteVibe: 'Morning sunlight & freshly brewed cocoa',
    dialogue: {
      idle: [
        'Found a warm sunbeam just for us!',
        'Even ten minutes counts as a win.',
        'You are doing better than you think.',
        'Fresh start energy is high today!',
      ],
      onFocusStart: [
        'You got this! I believe in you!',
        'Let us make this a bright block.',
        'Sunny paws cheering from the corner!',
        'Start small, smile big, keep going.',
      ],
      onFocusComplete: [
        'Yay! Another shining win in the books!',
        'High paw! That felt awesome!',
        'Look at you showing up for yourself.',
        'Warm sunbeams and fish for the hero!',
      ],
      onBossQuest: [
        'Tough quest? Good thing we are tougher!',
        'One step at a time—we will get there.',
        'Cheering loud for every minute you log!',
        'Boss Quest? More like big trophy soon!',
      ],
      onPet: [
        'Blep! Happy orange brain cell online!',
        'That warmed me right to my tail tip!',
        'Headbutt of pure sunshine incoming!',
        'Purr-fect! Feeling extra glowing now.',
        'More pets? I will gladly take them!',
      ],
    },
  },
  russian_blue: {
    personalityTag: 'Midnight Scholar',
    bio: 'Quiet, observant, and weirdly fluent in late-night problem sets. Watches over long reading blocks like a silver-slate sentinel.',
    favoriteVibe: 'Rain on the window & quiet libraries',
    dialogue: {
      idle: [
        'Quiet hours suit sharp thinking.',
        'The village is peaceful. Good time to read.',
        'Silence helps the hard ideas settle.',
        'I am listening to the rain with you.',
      ],
      onFocusStart: [
        'Quietly locking in. I am on watch.',
        'No noise. Just deep, clear focus.',
        'Let the timer fade into the background.',
        'I will keep guard until the chime.',
      ],
      onFocusComplete: [
        'Steady work. The quiet paid off.',
        'Sharp mind, calm finish. Well done.',
        'Another page turned in silence.',
        'Noted: impressive dedication today.',
      ],
      onBossQuest: [
        'Boss Quest sighted. Study it calmly.',
        'Long focus wins hard battles.',
        'One clear hypothesis at a time.',
        'The stars favor patient scholars.',
      ],
      onPet: [
        'A soft, rare purr just for you.',
        'Slow blink... you have my trust.',
        'Peaceful. Thank you for the pause.',
        'Even scholars enjoy good ear rubs.',
        'Quiet rumble of deep contentment.',
      ],
    },
  },
  siamese: {
    personalityTag: 'Dramatic Critic',
    bio: 'Has very strong opinions about your desk lighting, posture, and procrastination habits. Delivers dramatic pep talks because they care deeply.',
    favoriteVibe: 'Espresso aroma & theatrical playlists',
    dialogue: {
      idle: [
        'Sip water before I meow about it.',
        'Oh, we are opening the book? Iconic.',
        'I am judging that open tab... gently.',
        'Sit up straight, darling. Time to shine.',
      ],
      onFocusStart: [
        'Curtain up! Show me masterpiece focus.',
        'No distractions—my eyes are watching.',
        'Finally! Let the brilliance begin.',
        'Give me cinema. Give me concentration.',
      ],
      onFocusComplete: [
        'Standing ovation! Simply magnificent.',
        'Five stars! Would supervise again.',
        'Now THAT was main-character energy.',
        'Flawless finale. Fetch yourself a treat!',
      ],
      onBossQuest: [
        'A Boss Quest? Cue the orchestral strings!',
        'Today we slay dragons and finish drafts.',
        'Bold of this deadline to challenge us.',
        'Show no mercy. Only pure focus.',
      ],
      onPet: [
        'Oh! Finally, proper royal attention.',
        'Acceptable technique. Continue.',
        'Dramatic sigh... okay, I love it.',
        'Loud, theatrical purring activated!',
        'You are forgiven for stopping earlier.',
      ],
    },
  },
}

/**
 * Fallback personality for any cat whose ID, name, or breed isn't listed above.
 */
export const DEFAULT_CAT_PERSONALITY: CatPersonality = {
  personalityTag: 'Curious Companion',
  bio: 'A loyal village cat who loves sitting beside your timer and cheering every quiet minute of progress.',
  favoriteVibe: 'Cozy desks & fresh fish snacks',
  dialogue: {
    idle: [
      'Ready to study whenever you are.',
      'A little progress beats zero progress.',
      'Saving you a seat by the timer.',
    ],
    onFocusStart: [
      'Timer started! Let us focus together.',
      'Paws tucked in—deep work time!',
      'I will watch the clock for you.',
    ],
    onFocusComplete: [
      'Nice finish! Take a quick stretch.',
      'Session complete! Well earned fish.',
      'Great focus block—proud of you!',
    ],
    onBossQuest: [
      'Boss Quest on! Let us chip away.',
      'Big goal ahead—stay steady!',
      'Extra rewards await. You got this!',
    ],
    onPet: [
      'Purr... thanks for the pets!',
      'Soft blinks and happy whiskers.',
      'Cozy tail flick of approval!',
    ],
  },
}

export interface CatPersonalityInput {
  id?: string | null
  name?: string | null
  breed?: string | null
}

export function getCatPersonality(
  cat: CatPersonalityInput | null | undefined,
): CatPersonality {
  if (!cat) return DEFAULT_CAT_PERSONALITY

  if (typeof cat.id === 'string' && Object.hasOwn(CAT_PERSONALITIES_BY_ID, cat.id)) {
    return CAT_PERSONALITIES_BY_ID[cat.id]
  }

  const normalizedName =
    typeof cat.name === 'string' ? cat.name.trim().toLowerCase() : ''
  if (
    normalizedName &&
    Object.hasOwn(CAT_PERSONALITIES_BY_NAME, normalizedName)
  ) {
    return CAT_PERSONALITIES_BY_NAME[normalizedName]
  }

  if (
    typeof cat.breed === 'string' &&
    Object.hasOwn(CAT_PERSONALITIES_BY_BREED, cat.breed)
  ) {
    return CAT_PERSONALITIES_BY_BREED[cat.breed as CatBreed]
  }

  return DEFAULT_CAT_PERSONALITY
}
