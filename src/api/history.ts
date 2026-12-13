import { historyCreateParamsType } from '@/type/history';
import { ajax } from './index';
import chapterApi from './chapter';
import latestApi from './latest';

export interface HistoryFilters {
	keyword?: string;
	readSince?: number;
}

/**
 * @description: 历史记录接口
 * @return {*}
 */
const historyApi = {
	/**
	 * @description: 获取漫画最后阅读记录
	 * @param {number} mangaId
	 * @return {*}
	 */
	async get_latest(mangaId: number) {
		const res = await ajax({
			url: 'history/get_latest',
			data: { mangaId },
		});

		return res.data?.info || false;
	},

	/**
	 * @description: 添加历史记录
	 * @return {*}
	 */
	async add(params: historyCreateParamsType) {
		const http = await ajax.post('history', params)

		const response = http.data;
		return response
	},

	/**
	 * @description: 获取历史记录
	 * @return {*}
	 */
	async get_history(
		page: number | undefined = undefined,
		pageSize: number | undefined = undefined,
		filters?: HistoryFilters
	) {
		const http = await ajax.get('history', {
			params: { page, pageSize, ...filters },
		});
		const response = http.data;
		return response
	},

	async get(page: number | undefined = undefined, pageSize: number | undefined = undefined) {
		return this.get_history(page, pageSize)
	},

	/**
	 * @description: 删除历史记录
	 * @param {number} chapterId
	 * @return {*}
	 */
	async delete(chapterId: number) {
		const http = await ajax.delete(`history/${chapterId}`);
		const response = http.data;
		return response
	},

	/**
	 * @description: 删除所有历史记录
	 * @return {*}
	 */
	async read_all_chapters(mangaId: number) {
		const http = await ajax.put(`read-all-chapters/${mangaId}`, {});
		const response = http.data;
		return response
	},

	async unread_all_chapters(mangaId: number) {
		const http = await ajax.put(`unread-all-chapters/${mangaId}`, {});
		const response = http.data;
		return response
	},

	async is_read(chapterId: number) {
		const http = await ajax.get(`chapter-is-read/${chapterId}`);
		const response = http.data;
		return response.data
	},

	async mark_chapter_read(chapter: { chapterId: number; mediaId?: number; mangaId?: number; chapterName?: string }) {
		const validId = (id: number) => Number.isSafeInteger(id) && id > 0;
		const chapterId = Number(chapter.chapterId);
		if (!validId(chapterId)) throw new Error('无效的章节 ID');

		let mediaId = Number(chapter.mediaId);
		let mangaId = Number(chapter.mangaId);
		let chapterName = chapter.chapterName;
		const hasHistory = await this.is_read(chapterId);
		if (!validId(mangaId) || (!hasHistory && !validId(mediaId))) {
			const detail = await chapterApi.get_by_id(chapterId);
			mangaId = Number(detail?.mangaId);
			mediaId = Number(detail?.mediaId);
			chapterName ||= detail?.chapterName;
		}
		if (!hasHistory) await this.add({ mediaId, mangaId, chapterId, chapterName });
		return latestApi.add({ chapterId, mangaId, finish: true, page: 0, count: 0 });
	},
};

export default historyApi;
