// The 40 poses of the gingerbread character sheet, in sheet order (row by row, left to right). The index is the file
// name in public/ginger/NN.webp (see scripts/make-ginger-sprites.py).
export const POSES = [
  'hello', // 0  waving, mouth wide open
  'run', // 1  running with a puff of dust
  'jump', // 2  jumping for joy
  'shocked', // 3  hands on cheeks, eyes wide
  'proud', // 4  hands on hips, big grin, sparkles
  'cheer', // 5  fists up, laughing
  'thumbsup', // 6  winking thumbs up
  'peace', // 7  peace sign
  'celebrate', // 8  arms wide, sparkles
  'hugheart', // 9  hugging a big heart
  'love', // 10 heart eyes
  'laugh', // 11 rolling with laughter
  'calm', // 12 eyes closed, hands folded
  'lounge', // 13 lying on one side
  'whistle', // 14 whistling, strolling
  'dance', // 15 headphones, dancing
  'wonder', // 16 hand on chin, a question mark
  'idea', // 17 light bulb
  'shrug', // 18 shrugging
  'angry', // 19 fists clenched, frowning
  'scribe', // 20 writing on a scroll
  'daydream', // 21 sitting, rainbow in a thought bubble
  'wise', // 22 finger up, eyes closed
  'hope', // 23 hands clasped, sparkles
  'sad', // 24 head down
  'cry', // 25 crying, hugging knees
  'furious', // 26 steaming mad
  'scared', // 27 trembling, tears
  'silly', // 28 tongue out, squinting
  'sick', // 29 thermometer, green face
  'yawn', // 30 yawning, zzz
  'flat', // 31 face down on the ground, dizzy
  'cookie', // 32 nibbling a cookie
  'candycane', // 33 licking lips, candy cane
  'cocoa', // 34 hot chocolate
  'gift', // 35 holding a present
  'party', // 36 party hat and confetti
  'hero', // 37 red cape
  'santa', // 38 Santa hat and scarf
  'snowman' // 39 building a snowman
] as const;

export type Pose = (typeof POSES)[number];
