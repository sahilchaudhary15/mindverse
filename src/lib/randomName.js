// Made-up usernames like "CuriousFox42" so people do not need to use their real name.
const ADJECTIVES = ['Curious', 'Quiet', 'Bright', 'Swift', 'Calm', 'Bold', 'Clever', 'Cosmic', 'Gentle', 'Lucky', 'Mighty', 'Mystic', 'Silent', 'Sunny', 'Wild', 'Witty', 'Happy', 'Jolly', 'Funky', 'Turbo', 'Neon', 'Pixel', 'Royal', 'Sneaky', 'Zesty', 'Brave', 'Dreamy', 'Electric', 'Frosty', 'Lazy', 'Rocket', 'Shadow', 'Stellar', 'Thunder', 'Tiny'];
const ANIMALS = ['Fox', 'Owl', 'Panda', 'Tiger', 'Otter', 'Falcon', 'Wolf', 'Koala', 'Lynx', 'Raven', 'Dolphin', 'Eagle', 'Cobra', 'Moth', 'Yak', 'Hare', 'Cat', 'Pup', 'Bunny', 'Bear', 'Lion', 'Frog', 'Monkey', 'Penguin', 'Dino', 'Dragon', 'Shark', 'Turtle', 'Parrot', 'Bee', 'Hedgehog', 'Sloth', 'Alien', 'Robot', 'Ninja', 'Wizard', 'Ghost', 'Comet'];

const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function randomUsername() {
  const n = String(Math.floor(Math.random() * 90) + 10);
  return `${pick(ADJECTIVES)}${pick(ANIMALS)}${n}`.slice(0, 20);
}
