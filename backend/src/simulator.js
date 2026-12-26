import { Ball, Prediction } from "./models.js";
import { ballCommentary } from "./ai.js";
import { broadcastBall } from "./socket.js";

let timer = null;
const batters = ["A. Sharma", "V. Kohli", "S. Iyer", "R. Singh", "H. Pandya"];
const bowlers = ["J. Bumrah", "M. Siraj", "K. Yadav", "A. Patel"];

export async function startSimulator() {
  if (timer) return;
  await createDelivery();
  timer = setInterval(() => {
    createDelivery().catch(error => console.error("Simulator:", error.message));
  }, 3000);
}

async function createDelivery() {
  const last = await Ball.findOne({ matchId: "demo" }).sort({ seq: -1 }).lean();
  const seq = (last?.seq || 0) + 1;
  let innings = last?.innings || 1;
  let over = last?.over ?? 0;
  let ball = last?.ball || 0;
  let wickets = last?.wickets || 0;

  // Start the next over only after six legal deliveries.
  if (ball >= 6) {
    over += 1;
    ball = 0;
  }

  const legal = Math.random() >= 0.08;
  const wicket = Math.random() < 0.055 && legal;
  const scored = [0, 0, 1, 1, 2, 3, 4, 6][Math.floor(Math.random() * 8)];
  const runs = wicket ? 0 : scored;
  const extras = legal ? 0 : 1;
  const totalRuns = runs + extras;
  if (legal) ball += 1;
  if (wicket) wickets += 1;

  const delivery = {
    matchId: "demo", seq, innings, over, ball, wickets,
    runs, extras, totalRuns, wicket, legal,
    batter: batters[Math.floor(Math.random() * batters.length)],
    bowler: bowlers[Math.floor(Math.random() * bowlers.length)]
  };
  delivery.commentary = await ballCommentary(delivery).catch(() =>
    wicket ? "WICKET! A breakthrough on this delivery." :
    totalRuns === 0 ? "Dot ball, no runs added." :
    `${totalRuns} run${totalRuns === 1 ? "" : "s"} added from the delivery.`
  );

  const saved = await Ball.create(delivery);
  broadcastBall(saved.toObject());

  // Score predictions once the sixth legal ball of an over is completed.
  if (legal && ball === 6) {
    const overBalls = await Ball.find({ matchId: "demo", innings, over }).lean();
    const total = overBalls.reduce((sum, item) => sum + (item.totalRuns || 0), 0);
    const actual = total <= 5 ? "0-5" : total <= 10 ? "6-10" : "11+";
    const predictions = await Prediction.find({ matchId: "demo", innings, over, scored: false });
    const order = ["0-5", "6-10", "11+"];
    for (const prediction of predictions) {
      const distance = Math.abs(order.indexOf(prediction.bucket) - order.indexOf(actual));
      prediction.points = distance === 0 ? 10 : distance === 1 ? 3 : 0;
      prediction.scored = true;
      await prediction.save();
    }
  }
}
