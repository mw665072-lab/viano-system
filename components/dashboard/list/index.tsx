"use client"

import Image from "next/image"
import { StatusBadge } from "@/components/ui/status-badge"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Home, MapPin } from "lucide-react"

interface Property {
  id: string
  name: string
  subtitle: string
  image?: string
  status: string
  statusColor: string
  clientName?: string
}

interface PropertyListProps {
  properties: Property[]
  selectedProperty: Property | null
  onSelectProperty: (property: Property) => void
  isLoading?: boolean
}

export function PropertyList({ properties, selectedProperty, onSelectProperty, isLoading = false }: PropertyListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, index) => (
          <Card
            key={index}
            className="min-h-[90px] md:h-[100px] rounded-[16px] bg-white p-3"
          >
            <div className="flex items-center justify-between gap-3 w-full">
              <Skeleton className="w-14 h-14 md:w-[76px] md:h-[76px] flex-shrink-0 rounded-[12px]" />
              <div className="flex-1 min-w-0 flex flex-col gap-2">
                <Skeleton className="h-4 w-1/2 rounded" />
                <Skeleton className="h-4 w-3/4 rounded" />
              </div>
              <Skeleton className="flex-shrink-0 min-w-[70px] md:w-[97px] h-7 md:h-[33px] rounded-full" />
            </div>
          </Card>
        ))}
      </div>
    );
  }

  if (properties.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
          <Home className="w-8 h-8 text-gray-400" />
        </div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">No properties yet</h3>
        <p className="text-sm text-gray-500">Add a property to get started</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {properties.map((property) => (
        <Card
          key={property.id}
          className={`cursor-pointer transition-all min-h-[90px] md:h-[100px] rounded-[16px] ${selectedProperty?.id === property.id
            ? "bg-[#007AFF0D] border border-[#F3F4F4] py-3 px-3 md:px-4"
            : "bg-white hover:bg-slate-50 p-3"
            }`}
          onClick={() => onSelectProperty(property)}
        >
          <div className="flex items-center justify-between gap-3 w-full">
            <div className="relative w-14 h-14 md:w-[76px] md:h-[76px] flex-shrink-0 rounded-[12px] overflow-hidden bg-[#D9D9D9]">
              {property.image ? (
                <Image src={property.image} alt={property.name} fill sizes="76px" className="object-cover" />
              ) : (
                <img
                  src="/property-default-v2.png"
                  alt={property.name}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-sm font-semibold text-[#1E1E1E] leading-none tracking-normal">
                {property.clientName || 'No Client'}
              </h3>
              <p className="text-sm font-normal text-[#1E1E1E] leading-none tracking-normal truncate mt-1 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-gray-500 flex-shrink-0" />
                {property.subtitle}
              </p>
            </div>
            <StatusBadge status={property.status} className="flex-shrink-0 min-w-[70px] md:w-[97px] h-7 md:h-[33px] gap-1 md:gap-[10px] px-2 md:px-3 py-1 md:py-2 text-[10px] md:text-sm" />
          </div>
        </Card>
      ))}
    </div>
  )
}
