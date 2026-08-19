/*
 * Copyright (c) 2026 "Neo4j,"
 * Neo4j Sweden AB
 *
 * This file is part of Neo4j Browser and is licensed under GPL-3.0-or-later.
 *
 * POC adapter: it receives the existing application's graph response through
 * postMessage and maps it into Neo4j Browser's BasicNode/BasicRelationship
 * inputs. It deliberately does not open a Bolt connection or query Neo4j.
 */
import React, { useEffect, useMemo, useState } from 'react'
import { ThemeProvider } from 'styled-components'

import { GraphVisualizer } from 'neo4j-arc/graph-visualization'
import { BasicNode, BasicRelationship } from 'neo4j-arc/common'
import { normal as lightTheme } from 'browser-styles/themes'

type RawGraphItem = {
  id?: string
  label?: string
  srcId?: string
  dstId?: string
  properties?: Record<string, unknown>
}

type RawGraphPayload = {
  vertexSet?: Record<string, RawGraphItem>
  edgeSet?: Record<string, RawGraphItem>
}

type EmbedMessage = {
  type?: string
  payload?: RawGraphPayload
}

const MESSAGE_PREFIX = 'neo4j-browser-poc:'
const PAYLOAD_WINDOW_NAME_PREFIX = 'neo4j-browser-poc:'

const readInitialPayload = (): RawGraphPayload | null => {
  if (!window.name.startsWith(PAYLOAD_WINDOW_NAME_PREFIX)) return null
  try {
    return JSON.parse(window.name.slice(PAYLOAD_WINDOW_NAME_PREFIX.length))
  } catch {
    return null
  }
}

const asText = (value: unknown): string => {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

const asPropertyMap = (
  source: Record<string, unknown> | undefined
): { properties: Record<string, string>; propertyTypes: Record<string, string> } => {
  const entries = Object.entries(source || {})
  return {
    properties: Object.fromEntries(entries.map(([key, value]) => [key, asText(value)])),
    propertyTypes: Object.fromEntries(entries.map(([key, value]) => [key, typeof value]))
  }
}

const mapPayload = (payload: RawGraphPayload): { nodes: BasicNode[]; relationships: BasicRelationship[] } => {
  const rawNodes = Object.values(payload.vertexSet || {})
  const nodeIds = new Set(rawNodes.map(node => node.id).filter(Boolean) as string[])
  const nodes = rawNodes
    .filter((node): node is RawGraphItem & { id: string } => Boolean(node.id))
    .map(node => ({
      id: node.id,
      elementId: node.id,
      labels: [node.label || 'Entity'],
      ...asPropertyMap({ id: node.id, ...(node.properties || {}) })
    }))
  const relationships = Object.values(payload.edgeSet || {})
    .filter(
      (edge): edge is RawGraphItem & { id: string; srcId: string; dstId: string } =>
        Boolean(edge.id && edge.srcId && edge.dstId) &&
        nodeIds.has(edge.srcId as string) &&
        nodeIds.has(edge.dstId as string)
    )
    .map(edge => ({
      id: edge.id,
      elementId: edge.id,
      startNodeId: edge.srcId,
      endNodeId: edge.dstId,
      type: edge.label || 'RELATION',
      ...asPropertyMap({ id: edge.id, ...(edge.properties || {}) })
    }))

  return { nodes, relationships }
}

export function EmbeddedGraphApp(): JSX.Element {
  // 先读取父页面在 iframe window.name 中提供的小图。它让首次渲染不再依赖
  // postMessage 监听器和父页面 load 回调的竞争关系；收到新消息后仍可更新。
  const [payload, setPayload] = useState<RawGraphPayload | null>(() => readInitialPayload())
  const graph = useMemo(() => (payload ? mapPayload(payload) : null), [payload])

  useEffect(() => {
    const parentOrigin = document.referrer
      ? new URL(document.referrer).origin
      : null
    const notifyParent = (type: string, details?: Record<string, unknown>) => {
      if (window.parent !== window) {
        window.parent.postMessage(
          { type: `${MESSAGE_PREFIX}${type}`, details },
          parentOrigin || '*'
        )
      }
    }
    let requestTimer: number | undefined
    const onMessage = (event: MessageEvent<EmbedMessage>) => {
      if (parentOrigin && event.origin !== parentOrigin) return
      if (!event.data || event.data.type !== `${MESSAGE_PREFIX}render`) return
      if (requestTimer) window.clearInterval(requestTimer)
      setPayload(event.data.payload || {})
      notifyParent('received')
    }
    window.addEventListener('message', onMessage)
    notifyParent('ready')
    // 当父页面在 iframe 的首次 load 之后才挂载时，也能可靠地取得数据。
    const requestData = () => notifyParent('request-data')
    requestData()
    requestTimer = window.setInterval(requestData, 1000)
    return () => {
      window.clearInterval(requestTimer)
      window.removeEventListener('message', onMessage)
    }
  }, [])

  useEffect(() => {
    if (graph && window.parent !== window) {
      window.parent.postMessage(
        {
          type: `${MESSAGE_PREFIX}rendered`,
          details: { nodes: graph.nodes.length, relationships: graph.relationships.length }
        },
        document.referrer ? new URL(document.referrer).origin : '*'
      )
    }
  }, [graph])

  if (!graph) {
    return <div style={emptyStateStyle}>等待当前项目发送图谱数据（bridge v4）…</div>
  }
  if (!graph.nodes.length) {
    return <div style={emptyStateStyle}>当前查询没有可渲染的节点。</div>
  }

  return (
    <ThemeProvider theme={lightTheme}>
      <div style={canvasStyle}>
        <GraphVisualizer
          nodes={graph.nodes}
          relationships={graph.relationships}
          autocompleteRelationships={false}
          initialZoomToFit
          nodePropertiesExpandedByDefault
          useGeneratedDefaultColors={false}
        />
      </div>
    </ThemeProvider>
  )
}

const canvasStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  background: '#f5f5f5',
  fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif'
}

const emptyStateStyle: React.CSSProperties = {
  alignItems: 'center',
  color: '#717172',
  display: 'flex',
  fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif',
  height: '100%',
  justifyContent: 'center'
}
