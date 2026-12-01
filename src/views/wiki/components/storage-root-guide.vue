<template>
  <div class="storage-root-guide">
    <p><strong>当前挂载路径</strong>填写 Smanga 服务端能够读取的绝对目录。请先在飞牛、服务器或挂载工具中连接网盘，再选一个包含漫画目录的上层文件夹。网盘预设会填入名称、类型和图标，挂载路径需要按实际位置填写。</p>
    <p class="guide-image-note">按图中编号操作。点击图片可查看原始尺寸，图中的挂载目录使用示例值。</p>

    <section>
      <h3>飞牛 fnOS（以 115 网盘为例）</h3>
      <ol>
        <li>
          用创建挂载的飞牛账号打开<strong>文件管理 → 远程挂载</strong>。打开 115 网盘并确认能看到自己的漫画目录。还没有挂载时，先在这里连接网盘。
          <figure class="guide-figure">
            <a :href="remoteMountsImage" target="_blank" rel="noopener">
              <img :src="remoteMountsImage" width="580" height="382" loading="lazy" decoding="async" alt="飞牛文件管理中，先点左侧远程挂载，再找到 115 生活卡片">
            </a>
            <figcaption>图 1 · 在「远程挂载」中找到 115 生活</figcaption>
          </figure>
        </li>
        <li>
          找到要作为存储根的文件夹，查看地址栏或右键打开<strong>详细信息</strong>。如果有<strong>复制原始路径</strong>选项，就用它复制服务器上的完整路径。
          <figure class="guide-figure">
            <a :href="copyMountPathImage" target="_blank" rel="noopener">
              <img :src="copyMountPathImage" width="835" height="248" loading="lazy" decoding="async" alt="在 115 网盘卡片上右键选择详细信息，再点击原始路径右侧的复制图标">
            </a>
            <figcaption>图 2 · 右键打开「详细信息」，复制「原始路径」</figcaption>
          </figure>
        </li>
        <li>如果界面只显示「远程挂载 / 115」这样的导航名称，可以在飞牛 SSH 终端运行 <code>findmnt -o TARGET,FSTYPE</code> 查看挂载点，再用 <code>ls -la</code> 检查哪个目录下能看到熟悉的漫画文件夹。路径以自己的设备为准。</li>
      </ol>
      <p>如果在飞牛上用 Docker 部署 Smanga，拿到宿主机路径后，继续看下面的容器映射步骤。<a href="https://help.fnnas.com/articles/v1/contact/user-role" target="_blank" rel="noopener noreferrer">飞牛远程挂载与用户权限</a></p>
    </section>

    <section>
      <h3>其他网盘或直接安装 Smanga</h3>
      <p>在挂载工具中查看网盘的本地挂载点。OpenList、AList 的虚拟路径和 WebDAV 地址需要先通过系统或挂载工具映射成目录。</p>
      <ul>
        <li><strong>Linux</strong> 在 Smanga 所在的服务器上进入挂载目录，执行 <code>pwd -P</code> 显示完整路径，例如 <code>/mnt/cloud/115</code>。</li>
        <li><strong>Windows</strong> 在运行 Smanga 的电脑上，用资源管理器打开目标文件夹，按 <kbd>Alt</kbd> + <kbd>D</kbd> 选中地址栏，再按 <kbd>Ctrl</kbd> + <kbd>C</kbd> 复制路径，例如 <code>Z:\漫画</code>。使用映射盘符时，请确认运行 Smanga 的账号也能访问该盘符。</li>
      </ul>
    </section>

    <section>
      <h3>飞牛 Docker 部署映射整个 /vol02</h3>
      <p>确认网盘已经挂载后，在飞牛的 Smanga 容器设置里，将宿主机目录和容器目录都设为 <code>/vol02</code>。使用 Docker Compose 时，在 Smanga 服务的 <code>volumes</code> 中添加下面这一项。</p>
      <pre><code>volumes:
  - /vol02:/vol02</code></pre>
      <figure class="guide-figure">
        <a :href="dockerMappingImage" target="_blank" rel="noopener">
          <img :src="dockerMappingImage" width="660" height="199" loading="lazy" decoding="async" alt="飞牛 Docker 的 YAML 配置中，volumes 下的映射为 /vol02:/vol02">
        </a>
        <figcaption>图 3 · 飞牛 Docker 的「YAML 配置」节选</figcaption>
      </figure>
      <p>应用配置后，已经挂载在 <code>/vol02</code> 下的各个网盘共用这条映射，容器内外的路径相同。在 Smanga 里为每个网盘填写各自的完整目录，例如 <code>/vol02/115-example</code>。把示例路径换成你在飞牛上查到的实际路径。</p>
      <p>用 <code>docker exec smanga ls -la /vol02/115-example</code> 确认容器里能列出网盘中的漫画目录。把 <code>smanga</code> 换成实际容器名。如果在容器启动后才挂载或重新连接网盘，先确认飞牛能看到网盘内容，再重启 Smanga 容器并重新检查。<a href="https://docs.docker.com/engine/storage/bind-mounts/" target="_blank" rel="noopener noreferrer">Docker 目录映射文档</a></p>
      <p>如果网盘挂载在其他位置，请查看该目录在容器中的映射位置，填写容器内对应的完整网盘路径。</p>
    </section>

    <section>
      <h3>在 Smanga 添加存储根并绑定媒体库</h3>
      <ol>
        <li>
          进入<strong>存储根管理 → 新建存储根</strong>，选择对应的网盘预设或<strong>自定义</strong>，填写<strong>当前挂载路径</strong>。
          <figure class="guide-figure">
            <a :href="openStorageRootsImage" target="_blank" rel="noopener">
              <img :src="openStorageRootsImage" width="948" height="260" loading="lazy" decoding="async" alt="依次点击管理菜单齿轮、存储根管理和新建存储根">
            </a>
            <figcaption>图 4 · 打开管理菜单，进入「新建存储根」</figcaption>
          </figure>
          <figure class="guide-figure">
            <a :href="selectPresetImage" target="_blank" rel="noopener">
              <img :src="selectPresetImage" width="810" height="357" loading="lazy" decoding="async" alt="新建存储根表单中的 115 网盘预设位于第一张卡片">
            </a>
            <figcaption>图 5 · 选择与网盘匹配的预设</figcaption>
          </figure>
        </li>
        <li>
          点击<strong>测试路径</strong>。看到<strong>目录可访问</strong>后，勾选<strong>启用该存储根</strong>并保存。
          <figure class="guide-figure">
            <a :href="testStorageRootImage" target="_blank" rel="noopener">
              <img :src="testStorageRootImage" width="820" height="365" loading="lazy" decoding="async" alt="填写示例挂载路径，点击测试路径，确认绿色的目录可访问提示，再勾选启用并保存">
            </a>
            <figcaption>图 6 · 测试成功后，启用并保存存储根</figcaption>
          </figure>
        </li>
        <li>
          在媒体库中添加路径时，选择刚保存的<strong>存储根</strong>。例如存储根是 <code>/vol02/115-example</code>，漫画位于 <code>/vol02/115-example/漫画</code>，那么<strong>目录路径</strong>填写 <code>漫画</code>。漫画就在存储根目录时，填写 <code>.</code>。
          <figure class="guide-figure">
            <a :href="bindMediaPathImage" target="_blank" rel="noopener">
              <img :src="bindMediaPathImage" width="842" height="437" loading="lazy" decoding="async" alt="上图标出存储根下拉框和目录路径输入框，下图展示已绑定的 115 网盘和相对目录漫画">
            </a>
            <figcaption>图 7 · 上方是新建媒体库的路径表单，下方是已绑定路径的字段示例</figcaption>
          </figure>
        </li>
      </ol>
    </section>

    <section>
      <h3>路径检测或扫描失败时</h3>
      <ul>
        <li><strong>目录不存在或挂载尚未就绪。</strong>先在飞牛或宿主机打开挂载目录，再检查 Docker 映射和容器内路径。</li>
        <li><strong>Smanga 没有读取该目录的权限。</strong>检查运行 Smanga 的账号能否进入目录并读取文件。使用 Docker 时，也要检查容器中实际运行服务的账号权限。</li>
        <li><strong>目录可访问，但扫描不到漫画。</strong>确认挂载仍在线，容器里能看到实际文件，并检查媒体库填写的相对路径。</li>
        <li><strong>重新挂载后路径变化。</strong>如果新的挂载目录仍在 <code>/vol02</code> 下，且漫画目录结构保持原样，在已绑定的存储根中填写新的完整路径即可。</li>
      </ul>
    </section>
  </div>
</template>

<script setup>
import remoteMountsImage from '../assets/storage-root-guide/fnos-remote-mounts.png'
import copyMountPathImage from '../assets/storage-root-guide/fnos-copy-mount-path.png'
import dockerMappingImage from '../assets/storage-root-guide/fnos-docker-mapping.png'
import openStorageRootsImage from '../assets/storage-root-guide/smanga-open-storage-roots.png'
import selectPresetImage from '../assets/storage-root-guide/smanga-select-preset.png'
import testStorageRootImage from '../assets/storage-root-guide/smanga-test-storage-root.png'
import bindMediaPathImage from '../assets/storage-root-guide/smanga-bind-media-path.png'
</script>

<style scoped>
.storage-root-guide {
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.storage-root-guide section + section,
.storage-root-guide > p + section {
  margin-top: 1.25em;
}

.storage-root-guide h3 {
  font-size: 1.1em;
  font-weight: 600;
  margin: 0 0 0.5em;
}

.storage-root-guide ol,
.storage-root-guide ul {
  padding-inline-start: 1.5em;
}

.storage-root-guide ol {
  list-style: decimal outside;
}

.storage-root-guide ul {
  list-style: disc outside;
}

.storage-root-guide li + li {
  margin-top: 0.4em;
}

.storage-root-guide pre {
  margin: 0.75em 0;
  padding: 0.75em 1em;
  overflow-x: auto;
  border-radius: 0.4em;
  background: #f3f4f6;
  color: #374151;
  white-space: pre;
}

.storage-root-guide a {
  color: var(--el-color-primary, #2563eb);
  text-decoration: underline;
}

.guide-image-note {
  margin-top: 0.25em;
}

.guide-figure {
  margin: 0.8em 0 1em;
}

.guide-figure a {
  display: inline-block;
  max-width: 100%;
  line-height: 0;
  vertical-align: top;
}

.guide-figure img {
  display: block;
  max-width: 100%;
  height: auto;
  border: 1px solid #dbe3ee;
  border-radius: 0.45em;
}

.guide-figure figcaption {
  margin-top: 0.35em;
  color: #586579;
  font-size: 0.9em;
}
</style>
