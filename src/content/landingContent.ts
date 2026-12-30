/**
 * ============================================================================
 * PROFESSOR PURR — EDITABLE LANDING PAGE COPY
 * ============================================================================
 *
 * Edit ANY text on the `/` landing page from this single file — you do not
 * need to touch any React layout or styling files.
 *
 * Tips for safe editing:
 * - Change text inside quotes ('...' or "..."). Keep commas and brackets intact.
 * - Reorder items inside `howItWorks.steps` or `comingSoon.updates` by moving
 *   whole `{ ... }` blocks up or down.
 * - Add a new V2 roadmap card by copying one `{ title, tag, description }`
 *   object inside `comingSoon.updates` and editing its values.
 * - To show an optional feedback link in the footer, fill in BOTH
 *   `footer.feedbackLabel` and `footer.feedbackUrl`. Leave either blank ('')
 *   to hide the link.
 */

export interface LandingStepItem {
  title: string
  description: string
}

export interface LandingUpdateItem {
  title: string
  tag: string
  description: string
}

export interface LandingContent {
  header: {
    brandName: string
    loginLabel: string
    ctaLabel: string
  }
  hero: {
    eyebrow: string
    headline: string
    subhead: string
    primaryCta: string
    primaryCtaLoading: string
    secondaryCtaPrefix: string
    secondaryCtaLink: string
    verifyHint: string
    preview: {
      villageTitle: string
      villageMeta: string
      fishBadge: string
      focusCardTitle: string
      focusModeLabel: string
      focusTimer: string
      bossQuestBadge: string
      bossQuestName: string
      rewardBadge: string
    }
  }
  howItWorks: {
    heading: string
    intro: string
    steps: LandingStepItem[]
  }
  comingSoon: {
    statusBadge: string
    heading: string
    intro: string
    updates: LandingUpdateItem[]
    footerNote: string
  }
  bottomCta: {
    heading: string
    primaryCta: string
  }
  footer: {
    tagline: string
    guideLabel: string
    loginLabel: string
    feedbackLabel: string
    feedbackUrl: string
  }
}

export const landingContent: LandingContent = {
  // --------------------------------------------------------------------------
  // HEADER BAR (top navigation on `/`)
  // Controls the wordmark on the left, plus the login link and compact button
  // on the right (next to the Light / Dark theme toggle icon).
  // --------------------------------------------------------------------------
  header: {
    brandName: 'Professor Purr',
    loginLabel: 'Log in',
    ctaLabel: 'Start Focusing',
  },

  // --------------------------------------------------------------------------
  // HERO SECTION (above the fold on `/`)
  // Controls the main headline, description, primary Guest-mode CTA button,
  // secondary login link, and the labels inside the mini village preview card.
  // Set `eyebrow` to '' if you want to hide the small pill above the headline.
  // --------------------------------------------------------------------------
  hero: {
    eyebrow: 'Free Cozy Pixel-Art Study Timer',
    headline: 'Focus to grow your own cozy cat village.',
    subhead:
      'A free study timer where every focus session earns XP & Fish to build village plots, adopt companion cats, and turn deadlines into Boss Quests.',
    primaryCta: 'Start Focusing Free — No Signup',
    primaryCtaLoading: 'Opening your village...',
    secondaryCtaPrefix: 'Already have a village?',
    secondaryCtaLink: 'Log in',
    verifyHint: 'Quick verification check before opening your guest village...',
    preview: {
      villageTitle: 'Cat Village',
      villageMeta: '3/6 Plots Built',
      fishBadge: '420 Fish',
      focusCardTitle: 'Focus Session',
      focusModeLabel: 'Cozy Mode',
      focusTimer: '25:00',
      bossQuestBadge: 'Boss Quest · +20%',
      bossQuestName: 'Organic Chem Midterm',
      rewardBadge: '+30 XP & Fish',
    },
  },

  // --------------------------------------------------------------------------
  // 3-STEP LOOP ("How It Works")
  // Controls the heading, short intro, and the 3 step cards.
  // Reorder steps by swapping whole `{ title, description }` blocks.
  // --------------------------------------------------------------------------
  howItWorks: {
    heading: 'How It Works',
    intro:
      'Three simple steps from opening your notes to growing a cozy pixel village.',
    steps: [
      {
        title: 'Pick Your Focus Mode',
        description:
          'Choose Cozy, Balanced, or Strict sessions from 5 to 120 minutes depending on how locked-in you need to be.',
      },
      {
        title: 'Turn Deadlines into Boss Quests',
        description:
          'Attach upcoming exams or assignments to earn +20% bonus XP & Fish when you complete sessions.',
      },
      {
        title: 'Grow Your Cat Village',
        description:
          'Spend Fish to build new plots, upgrade huts, and assign companion cats for passive study buffs.',
      },
    ],
  },

  // --------------------------------------------------------------------------
  // COMING SOON & UPDATES (V2 Roadmap block)
  // Controls the status badge, heading, intro, list of upcoming features, and
  // the bottom note inside the roadmap card.
  // Add, remove, or reorder items in `updates` freely — the grid adjusts!
  // --------------------------------------------------------------------------
  comingSoon: {
    statusBadge: 'In Active Development',
    heading: 'What’s Coming Next (V2 Updates)',
    intro:
      'Professor Purr is actively being developed based on your feedback. Here is what we’re building next:',
    updates: [
      {
        title: 'Deeper Cat Personalities',
        tag: 'Companions',
        description:
          'Unique traits, cozy interactions, and unlockable mini-stories for your villagers.',
      },
      {
        title: 'Expanded Village World',
        tag: 'World',
        description:
          'More buildings, upgrades, and ways to customize your study space.',
      },
      {
        title: 'Cozy Atmosphere & Audio',
        tag: 'Audio & Polish',
        description: 'Built-in ambient study sounds and smoother animations.',
      },
      {
        title: 'Gentle Study Together Rooms',
        tag: 'Co-Working',
        description: 'Optional low-pressure co-working with other students.',
      },
    ],
    footerNote:
      'Start as a guest today, or save your village anytime to carry your progress into V2.',
  },

  // --------------------------------------------------------------------------
  // BOTTOM CALL TO ACTION
  // Controls the final banner heading and primary Guest-mode button.
  // --------------------------------------------------------------------------
  bottomCta: {
    heading: 'Ready for your first 25-minute quest?',
    primaryCta: 'Start Focusing Free',
  },

  // --------------------------------------------------------------------------
  // FOOTER LINKS
  // Controls the footer tagline and links. To enable a Feedback link, fill in
  // both `feedbackLabel` (e.g. 'Send Feedback') and `feedbackUrl` (https://...).
  // --------------------------------------------------------------------------
  footer: {
    tagline: 'Professor Purr — Cozy Cat Study Timer & Focus Village',
    guideLabel: 'Guide',
    loginLabel: 'Log in',
    feedbackLabel: '',
    feedbackUrl: '',
  },
}
