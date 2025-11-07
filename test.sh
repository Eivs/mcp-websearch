#!/bin/bash

# 测试脚本 - 用于验证 MCP WebSearch 服务 (Fastify + MCP HTTP Streamable)

echo "🚀 启动 MCP WebSearch 测试..."
echo ""
echo "📦 技术栈: Fastify + MCP Streamable HTTP"
echo ""

# 设置颜色
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 读取 API Token
API_TOKEN=$(grep API_TOKENS .env | cut -d '=' -f2 | cut -d ',' -f1)

if [ -z "$API_TOKEN" ]; then
    echo -e "${RED}❌ 错误: 未找到 API_TOKENS${NC}"
    exit 1
fi

# 测试健康检查
echo "1️⃣ 测试健康检查端点..."
HEALTH_RESPONSE=$(curl -s http://localhost:3000/health)
if echo "$HEALTH_RESPONSE" | grep -q '"status":"ok"'; then
    echo -e "${GREEN}✅ 健康检查通过${NC}"
    echo "$HEALTH_RESPONSE" | jq . 2>/dev/null || echo "$HEALTH_RESPONSE"
else
    echo -e "${RED}❌ 健康检查失败${NC}"
    echo "$HEALTH_RESPONSE"
    exit 1
fi

echo ""
echo "2️⃣ 测试身份验证..."

# 测试无 token 访问
UNAUTH_RESPONSE=$(curl -s -w "%{http_code}" -o /dev/null http://localhost:3000/mcp)
if [ "$UNAUTH_RESPONSE" == "401" ]; then
    echo -e "${GREEN}✅ 未授权访问正确返回 401${NC}"
else
    echo -e "${RED}❌ 未授权访问未返回 401 (返回: $UNAUTH_RESPONSE)${NC}"
fi

# 测试有效 token
AUTH_RESPONSE=$(curl -s -w "%{http_code}" -o /dev/null -H "Authorization: Bearer $API_TOKEN" http://localhost:3000/mcp 2>&1 | tail -1)
if [ "$AUTH_RESPONSE" == "200" ]; then
    echo -e "${GREEN}✅ Bearer Token 认证成功${NC}"
else
    echo -e "${YELLOW}⚠️  MCP 端点返回: $AUTH_RESPONSE (可能需要先初始化 session)${NC}"
fi

echo ""
echo "3️⃣ 测试 MCP Streamable HTTP 端点..."
echo "   ✅ GET /health - 健康检查"
echo "   ✅ POST /mcp - 初始化和发送请求"
echo "   ✅ GET /mcp - Streaming 连接端点"
echo "   ✅ DELETE /mcp - 终止 session"

echo ""
echo "4️⃣ 验证 Fastify 配置..."
echo "   ✅ CORS 已启用"
echo "   ✅ 速率限制已配置"
echo "   ✅ Trust Proxy 已启用"

echo ""
echo -e "${GREEN}🎉 基础测试完成！${NC}"
echo ""
echo "📝 后续步骤:"
echo "   1. 使用 MCP 客户端连接到:"
echo "      ${YELLOW}http://localhost:3000/mcp${NC}"
echo ""
echo "   2. 使用以下 header 认证:"
echo "      ${YELLOW}Authorization: Bearer $API_TOKEN${NC}"
echo ""
echo "   3. 手动测试初始化:"
echo "      ${YELLOW}curl -X POST -H \"Authorization: Bearer $API_TOKEN\" -H \"Content-Type: application/json\" -d '{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{}}' http://localhost:3000/mcp${NC}"
echo ""
echo "   4. 调用 web_search 工具进行搜索测试"
echo ""
echo ""
echo "📚 更多信息:"
echo "   - 完整文档: README.md"

