<template>
  <div class="sidebar-pc">
    <el-menu router :default-active="menuActive" :class="['sidebar', 'sidebar-pc', { close: config.sidebarCollapse }]"
      @select="handle_select" :collapse="config.sidebarCollapse" :collapse-transition="true">
      <!-- 顶部占位符 -->
      <div class="top-seat" v-if="config.androidTopSeat"></div>
      <el-menu-item index="/" class="no-padding">
        <div :class="['logo', 'posted', { 'collapse': !config.sidebarCollapse }]">
          <img v-show="config.sidebarCollapse" src="@/assets/logo2.png" alt="logo">
          <logo v-show="!config.sidebarCollapse" />
        </div>
      </el-menu-item>

      <!-- 媒体库列表 -->
      <el-sub-menu v-if="userConfig.showSidebarMediaList" index="mediaList">
        <template #title>
          <i :class="['sidebar-sub-icon', 'colour']">
            <svg class="icon" aria-hidden="true">
              <use :xlink:href="'#colour-media-list'"></use>
            </svg>
          </i>

          <span>{{ $t('sidebar.mediaList') }}</span>
        </template>

        <template v-for="media in mediaList" :key="media.mediaId">
          <template v-if="media">
            <el-menu-item :index="media_route_index(media)">
              {{ media.mediaName }}
            </el-menu-item>
          </template>

        </template>
      </el-sub-menu>

      <!-- 设置列表 -->
      <template v-for="routeItem in routes" :key="routeItem.path">
        <template v-if="menuVisible(routeItem)">

          <el-sub-menu :index="routeItem.path" v-if="routeItem.meta.submenu">
            <template #title>
              <i :class="['sidebar-sub-icon', 'colour']">
                <svg class="icon" aria-hidden="true">
                  <use :xlink:href="'#colour-' + routeItem.meta.icon"></use>
                </svg>
              </i>

              <span>{{ $t(`sidebar.${routeItem.meta.title}`) }}</span>
            </template>

            <template v-for="childrenItem in routeItem.children" :key="childrenItem.path">
              <template v-if="menuVisible(childrenItem)">
                <el-menu-item :index="childrenItem.path">
                  <i :class="['sidebar-icon', 'colour', { 'collapse': config.sidebarCollapse }]">
                    <svg class="icon" aria-hidden="true">
                      <use :xlink:href="'#colour-' + childrenItem.meta.icon"></use>
                    </svg>
                  </i>
                  <template #title>{{ $t(`sidebar.${childrenItem.meta.title}`) }}</template>
                </el-menu-item>
              </template>

            </template>

          </el-sub-menu>

          <el-menu-item :index="routeItem.path" v-else>
            <i :class="['sidebar-icon', 'colour', 'colour-' + routeItem.meta.icon]"></i>
            <template #title>{{ $t(`sidebar.${routeItem.meta.title}`) }}</template>
          </el-menu-item>
          <li v-if="routeItem.name === 'wiki'" role="none">
            <OnlineDocsLink
              role="menuitem"
              class="el-menu-item sidebar-online-docs"
              :class="{ 'icon-only': config.sidebarCollapse }"
              :icon-only="config.sidebarCollapse"
            />
          </li>

        </template>
      </template>

    </el-menu>
  </div>

  <div class="sidebar-phone">
    <el-drawer v-model="config.sidebarCollapse" size="auto" direction="ltr" :with-header="false">
      <!-- 顶部占位符 -->
      <div class="top-seat" v-if="config.androidTopSeat"></div>
      <el-menu router class="sidebar sidebar-phone" :default-active="menuActive" @select="handle_select">
        <!--<logo/>-->
        <el-menu-item index="/" class="no-padding">
          <div :class="['logo', 'posted']">
            <logo />
          </div>
        </el-menu-item>

        <!-- 媒体库列表 -->
        <el-sub-menu v-if="userConfig.showSidebarMediaList" index="mediaList">
          <template #title>
            <i :class="['sidebar-sub-icon', 'colour']">
              <svg class="icon" aria-hidden="true">
                <use :xlink:href="'#colour-media-list'"></use>
              </svg>
            </i>

            <span>{{ $t('sidebar.mediaList') }}</span>
          </template>

          <template v-for="media in mediaList" :key="media.mediaId">
            <template v-if="media">
              <el-menu-item :index="media_route_index(media)">
                {{ media.mediaName }}
              </el-menu-item>
            </template>

          </template>
        </el-sub-menu>

        <template v-for="routeItem in routes" :key="routeItem.path">
          <template v-if="menuVisible(routeItem)">

            <el-sub-menu :index="routeItem.path" v-if="routeItem.meta.submenu">
              <template #title>
                <i :class="['sidebar-sub-icon', 'colour']">
                  <svg class="icon" aria-hidden="true">
                    <use :xlink:href="'#colour-' + routeItem.meta.icon"></use>
                  </svg>
                </i>

                <span>{{ $t(`sidebar.${routeItem.meta.title}`) }}</span>
              </template>

              <template v-for="childrenItem in routeItem.children" :key="childrenItem.path">
                <template v-if="menuVisible(childrenItem)">
                  <el-menu-item :index="childrenItem.path">
                    <i :class="['sidebar-icon', 'colour', { 'collapse': config.sidebarCollapse }]">
                      <svg class="icon" aria-hidden="true">
                        <use :xlink:href="'#colour-' + childrenItem.meta.icon"></use>
                      </svg>
                    </i>
                    <template #title>{{ $t(`sidebar.${childrenItem.meta.title}`) }}</template>
                  </el-menu-item>
                </template>

              </template>

            </el-sub-menu>

            <el-menu-item :index="routeItem.path" v-else>
              <i :class="['sidebar-icon', 'colour', 'colour-' + routeItem.meta.icon]"></i>
              <template #title>{{ $t(`sidebar.${routeItem.meta.title}`) }}</template>
            </el-menu-item>
            <li v-if="routeItem.name === 'wiki'" role="none">
              <OnlineDocsLink
                role="menuitem"
                class="el-menu-item sidebar-online-docs"
                @click="config.sidebarCollapse = false"
              />
            </li>

          </template>
        </template>

      </el-menu>
    </el-drawer>
  </div>
</template>

<script lang="ts" setup>
import OnlineDocsLink from './online-docs-link.vue';
import { ref, onMounted, onUnmounted, computed } from 'vue'
import router from '@/router';
import { config, userConfig } from '@/store';
import Logo from "@/layout/components/logo.vue";
import { useRoute } from 'vue-router';
import { Cookies } from '@/utils';
import useBrowseStore from '@/store/browse';
import mediaApi from '@/api/media';
import { mediaType } from '@/type/media';
import { onMediaOperation } from '@/utils/cache';
const browse = useBrowseStore();
const route = useRoute();

type routeItem = {
  meta: {
    submenu?: boolean;
    sidebar: boolean;
    icon: string;
    title: string;
  },
  path: string;
  name: string;
  children: routeItem[];
}

const routes = computed<routeItem[]>(() => {
  return router.options.routes as any;
})

const menuActive = computed(() => {
  switch (route.path) {
    case '/manga-list':
      return '/media-list';
    case '/chapter-list':
      return '/media-list';
    case '/manga-info':
      return '/media-list';
    default:
      return route.path;
  }

})

const mediaList = ref<mediaType[]>([])

const menuVisible = computed(() => (router: any) => {
  // 路由是否显示在侧边栏
  const showSidebar = router.meta?.sidebar;
  if (!showSidebar) {
    return false;
  }

  // 是否需要管理员权限
  const isAdmin = Cookies.getRole() === 'admin';
  const onlyAdmin = router.meta?.onlyAdmin;

  if (onlyAdmin && !isAdmin) {
    return false;
  }

  return true;

})

function media_route_index(media: mediaType) {
  if (media.mediaType === 1 && userConfig.singleMediadirectChapterPage) {
    return '/chapter-list?mediaId=' + media.mediaId;
  } else {
    return '/manga-list?mediaId=' + media.mediaId;
  }
}

function handle_select() {
  // 清空页码缓存
  browse.mangaListPage = 1;
  browse.mangaListPageSizeCache = 0;
  browse.chapterListPage = 1;
  browse.chapterListPageSizeCache = 0;
}

async function load_media_list() {
  const mediaReponse = await mediaApi.get()
  mediaList.value = mediaReponse.list;
}

const stopMediaOperationListener = onMediaOperation(load_media_list);
onUnmounted(stopMediaOperationListener);

onMounted(async () => {
  await load_media_list();
  config.sidebarCollapse = false;
})
</script>

<style>
.icon {
  width: 1em;
  height: 1em;
  vertical-align: -0.15em;
  fill: currentColor;
  overflow: hidden;
}
</style>
<style scoped lang="less">
// icon默认vertical-align: -.15em; element会毁坏样式 所以我们覆盖回来 如果以后有其他问题 记得去看阿里icon原生样式
.sidebar-sub-icon {
  font-size: 4.2rem;
  transform: translate(-.8rem);
  .icon {
    vertical-align: -.15em;
  }
}

.sidebar-icon {
  font-size: 2.6rem;
  transform: translate(-1rem);
  .icon {
    vertical-align: -.15em;
  }
}

.sidebar-icon.collapse {
  transform: translate(-1rem);
}

//响应式手机
@media only screen and (max-width: 1199px) {
  .sidebar-pc {
    display: none;
  }
}

@media only screen and (min-width: 1200px) {
  .sidebar-phone {
    display: none;
  }
}

.top-seat {
  height: 4rem;
  background-color: @s-background;
}

.el-menu {
  border: 0;
}

.sidebar {
  height: 100vh;
  overflow-x: hidden;
  overflow-y: auto;
}

.sidebar:not(.el-menu--collapse) {
  width: 20rem;
}

.sidebar-online-docs {
  gap: 0.8rem;

  &.icon-only {
    justify-content: center;
    padding: 0;
  }
}

.posted {
  width: 100%;
  color: #5cdbd3;
  font-size: 30px;
  height: 60px;
  line-height: 60px;

  span {
    line-height: 60px;
    text-wrap: inherit;
  }

  img {
    width: 64px;
    height: 60px;
  }
}

.logo.collapse {
  display: flex;
}

.no-padding {
  padding: 0 !important;
}
</style>
