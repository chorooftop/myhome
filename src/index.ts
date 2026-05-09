import "dotenv/config";
import cron from "node-cron";
import { loadConfig } from "./config/load";
import { runDaily } from "./runDaily";
import { logger } from "./utils/log";

async function main(): Promise<void> {
  const config = loadConfig();
  logger.info(
    {
      user: config.user.name,
      anchor: config.region.anchor.address,
      cron: config.notification.schedule_cron,
      tz: config.notification.timezone,
    },
    "MyHouse 시작",
  );

  if (process.argv.includes("--once")) {
    await runDaily(config);
    return;
  }

  cron.schedule(
    config.notification.schedule_cron,
    () => {
      runDaily(config).catch((err) =>
        logger.error({ err }, "runDaily 예외"),
      );
    },
    { timezone: config.notification.timezone },
  );
  logger.info(
    `cron 등록 완료 — '${config.notification.schedule_cron}' (${config.notification.timezone})`,
  );
}

main().catch((err) => {
  logger.error({ err }, "main 실패");
  process.exit(1);
});
