import { Global, Module } from '@nestjs/common';
import { APP_CONFIG } from '../../config/config.module.js';
import type { AppConfig } from '../../config/env.js';
import { ConsolePushSender, MemoryPushSender, PUSH_SENDER, type PushSender, WebPushSender } from './push-sender.js';
import { ConsoleSmsSender, FileSmsSender, MemorySmsSender, SMS_SENDER, type SmsSender } from './sms-sender.js';

export function createSmsSender(config: AppConfig): SmsSender {
	switch (config.SMS_DRIVER) {
		case 'file':
			return new FileSmsSender(config.SMS_FILE!);
		case 'memory':
			return new MemorySmsSender();
		default:
			return new ConsoleSmsSender();
	}
}

export function createPushSender(config: AppConfig): PushSender {
	switch (config.WEB_PUSH_DRIVER) {
		case 'webpush':
			return new WebPushSender(config.VAPID_PUBLIC_KEY!, config.VAPID_PRIVATE_KEY!, config.VAPID_SUBJECT!);
		case 'memory':
			return new MemoryPushSender(config.VAPID_PUBLIC_KEY ?? null);
		default:
			return new ConsolePushSender(config.VAPID_PUBLIC_KEY ?? null);
	}
}

@Global()
@Module({
	providers: [
		{ provide: SMS_SENDER, inject: [APP_CONFIG], useFactory: createSmsSender },
		{ provide: PUSH_SENDER, inject: [APP_CONFIG], useFactory: createPushSender }
	],
	exports: [SMS_SENDER, PUSH_SENDER]
})
export class NotificationsModule {}
