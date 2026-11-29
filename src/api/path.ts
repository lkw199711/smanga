import { ajax } from './index';
import { onMediaOperation } from '@/utils/cache';
import type {ScanPreviewInput, ScanPreviewResult, ScanTriggerResult} from '@/type/scan';

const pathApi = {
	/**
	 * 获取路径记录
	 * @param mediaId
	 * @param page
	 * @param pageSize
	 */
	async get_path(mediaId: number, page: number, pageSize: number, archived?: boolean) {
		const res = ajax({
			url: 'path',
			params: { mediaId, page, pageSize, archived },
		});

		return (await res).data;
	},

	async get(mediaId: number) {
		const httpResponse = await ajax.get('path', { params: { mediaId } });
		return httpResponse.data;
	},

	/**
	 * 扫描路径
	 * @param mediaId
	 * @param path
	 * @param pathId
	 */
	async rescan_path(pathId: any) {
		const res = ajax.put(`path/${pathId}/rescan`);
		return (await res).data.data as ScanTriggerResult;
	},

	/**
	 * 扫描路径
	 * @param mediaId
	 * @param path
	 * @param pathId
	 */
	async scan_path(pathId: any) {
		const res = ajax({
			method: 'PUT',
			url: `path/scan/${pathId}`,
		});

		return (await res).data.data as ScanTriggerResult;
	},
	async reload_meta(pathId: number) {
		await ajax.post(`path/${pathId}/reload-meta`);
	},

	async preview_path(pathForm: ScanPreviewInput): Promise<ScanPreviewResult> {
		const http = await ajax.post('path/scan-preview', pathForm);
		return http.data.data;
	},

	async preview_path_by_id(pathId: number): Promise<ScanPreviewResult> {
		const http = await ajax.get(`path/${pathId}/scan-preview`);
		return http.data.data;
	},

	/**
	 * 删除路径
	 * @param pathId
	 */
	async delete_path(pathId: any, deleteFile = false, purge = false) {
		const response = await ajax.delete(`path/${pathId}`, { data: { deleteFile, purge } });
		onMediaOperation();
		return response.data;
	},

	async restore(pathId: number) {
		const response = await ajax.post(`path/${pathId}/restore`);
		onMediaOperation();
		return response.data;
	},

	/**
	 * 批量删除路径
	 * @param pathIds 路径ID数组
	 */
	async batch_delete_path(pathIds: number[]) {
		const response = await ajax.delete(`path/${pathIds.join(',')}/batch`, { data: { pathIds } });
		onMediaOperation();
		return response.data;
	},

	/**
	 * 新增路径
	 * @param mediaId
	 * @param path
	 */
	async add_path(mediaId: any, pathForm: any) {
		const http = await ajax.post('path', Object.assign({ mediaId }, pathForm));
		const response = http.data;
		return response.data;
	},

	async update_path(pathId: any, pathForm: any) {
		const http = await ajax.put(`path/${pathId}`, pathForm);
		const response = http.data;
		return response.data;
	}
};

export default pathApi;
