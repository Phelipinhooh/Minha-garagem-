
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "maintenance_attachments": {
                  Row: {
                    "created_at": string,"document_type": string,"file_name": string,"file_path": string,"file_size": number,"id": string,"maintenance_id": string,"mime_type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"document_type": string,"file_name": string,"file_path": string,"file_size": number,"id"?: string,"maintenance_id": string,"mime_type": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"document_type"?: string,"file_name"?: string,"file_path"?: string,"file_size"?: number,"id"?: string,"maintenance_id"?: string,"mime_type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_attachments_maintenance_fk"
      columns: ["maintenance_id","user_id"]
isOneToOne: false
      referencedRelation: "maintenance_records"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "maintenance_attachments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_categories": {
                  Row: {
                    "catalog_version": string | null,"created_at": string,"description": string | null,"id": string,"is_active": boolean,"is_system": boolean,"name": string,"sort_order": number,"updated_at": string,"user_id": string | null,"vehicle_type_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "catalog_version"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"is_system"?: boolean,"name": string,"sort_order"?: number,"updated_at"?: string,"user_id"?: string | null,"vehicle_type_id"?: string | null
                  }
                  Update: {
                    "catalog_version"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"is_system"?: boolean,"name"?: string,"sort_order"?: number,"updated_at"?: string,"user_id"?: string | null,"vehicle_type_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_categories_vehicle_type_id_fkey"
      columns: ["vehicle_type_id"]
isOneToOne: false
      referencedRelation: "vehicle_types"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_items": {
                  Row: {
                    "created_at": string,"id": string,"item_brand": string | null,"item_model": string | null,"item_name": string,"maintenance_id": string,"quantity": number | null,"total_amount": number | null,"unit_amount": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"item_brand"?: string | null,"item_model"?: string | null,"item_name": string,"maintenance_id": string,"quantity"?: number | null,"total_amount"?: number | null,"unit_amount"?: number | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"item_brand"?: string | null,"item_model"?: string | null,"item_name"?: string,"maintenance_id"?: string,"quantity"?: number | null,"total_amount"?: number | null,"unit_amount"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_items_maintenance_fk"
      columns: ["maintenance_id","user_id"]
isOneToOne: false
      referencedRelation: "maintenance_records"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "maintenance_items_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_ocr_results": {
                  Row: {
                    "attachment_id": string | null,"confidence_data": Json | null,"created_at": string,"extracted_data": NonNullable<Json>,"id": string,"maintenance_id": string,"processed_at": string,"provider": string,"reviewed_by_user": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attachment_id"?: string | null,"confidence_data"?: Json | null,"created_at"?: string,"extracted_data": NonNullable<Json>,"id"?: string,"maintenance_id": string,"processed_at"?: string,"provider": string,"reviewed_by_user"?: boolean,"user_id": string
                  }
                  Update: {
                    "attachment_id"?: string | null,"confidence_data"?: Json | null,"created_at"?: string,"extracted_data"?: NonNullable<Json>,"id"?: string,"maintenance_id"?: string,"processed_at"?: string,"provider"?: string,"reviewed_by_user"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_ocr_results_attachment_fk"
      columns: ["attachment_id","user_id"]
isOneToOne: false
      referencedRelation: "maintenance_attachments"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "maintenance_ocr_results_maintenance_fk"
      columns: ["maintenance_id","user_id"]
isOneToOne: false
      referencedRelation: "maintenance_records"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "maintenance_ocr_results_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_records": {
                  Row: {
                    "amount": number | null,"client_request_id": string,"created_at": string,"custom_type": string | null,"id": string,"is_retroactive": boolean,"item_brand": string | null,"item_model": string | null,"item_name": string,"maintenance_category_id": string,"maintenance_date": string,"notes": string | null,"ocr_processed": boolean,"ocr_reviewed": boolean,"odometer": number,"updated_at": string,"user_id": string,"vehicle_id": string,"warranty_days": number | null,"warranty_expiration_date": string | null,"warranty_months": number | null,"warranty_odometer": number | null,"warranty_type": string | null,"workshop_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"client_request_id": string,"created_at"?: string,"custom_type"?: string | null,"id"?: string,"is_retroactive"?: boolean,"item_brand"?: string | null,"item_model"?: string | null,"item_name": string,"maintenance_category_id": string,"maintenance_date": string,"notes"?: string | null,"ocr_processed"?: boolean,"ocr_reviewed"?: boolean,"odometer": number,"updated_at"?: string,"user_id": string,"vehicle_id": string,"warranty_days"?: number | null,"warranty_expiration_date"?: string | null,"warranty_months"?: number | null,"warranty_odometer"?: number | null,"warranty_type"?: string | null,"workshop_name"?: string | null
                  }
                  Update: {
                    "amount"?: number | null,"client_request_id"?: string,"created_at"?: string,"custom_type"?: string | null,"id"?: string,"is_retroactive"?: boolean,"item_brand"?: string | null,"item_model"?: string | null,"item_name"?: string,"maintenance_category_id"?: string,"maintenance_date"?: string,"notes"?: string | null,"ocr_processed"?: boolean,"ocr_reviewed"?: boolean,"odometer"?: number,"updated_at"?: string,"user_id"?: string,"vehicle_id"?: string,"warranty_days"?: number | null,"warranty_expiration_date"?: string | null,"warranty_months"?: number | null,"warranty_odometer"?: number | null,"warranty_type"?: string | null,"workshop_name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_records_maintenance_category_id_fkey"
      columns: ["maintenance_category_id"]
isOneToOne: false
      referencedRelation: "maintenance_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_records_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_records_vehicle_fk"
      columns: ["vehicle_id","user_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"maintenance_reminders": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"description": string,"id": string,"maintenance_category_id": string,"notes": string | null,"notification_enabled": boolean,"status": string,"target_date": string | null,"target_odometer": number | null,"updated_at": string,"user_id": string,"vehicle_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"description": string,"id"?: string,"maintenance_category_id": string,"notes"?: string | null,"notification_enabled"?: boolean,"status"?: string,"target_date"?: string | null,"target_odometer"?: number | null,"updated_at"?: string,"user_id": string,"vehicle_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"maintenance_category_id"?: string,"notes"?: string | null,"notification_enabled"?: boolean,"status"?: string,"target_date"?: string | null,"target_odometer"?: number | null,"updated_at"?: string,"user_id"?: string,"vehicle_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_reminders_maintenance_category_id_fkey"
      columns: ["maintenance_category_id"]
isOneToOne: false
      referencedRelation: "maintenance_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_reminders_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_reminders_vehicle_fk"
      columns: ["vehicle_id","user_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"odometer_corrections": {
                  Row: {
                    "created_at": string,"id": string,"new_value": number,"old_value": number,"reading_date": string,"reading_id": string,"reason": string,"user_id": string,"vehicle_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"new_value": number,"old_value": number,"reading_date": string,"reading_id": string,"reason": string,"user_id": string,"vehicle_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"new_value"?: number,"old_value"?: number,"reading_date"?: string,"reading_id"?: string,"reason"?: string,"user_id"?: string,"vehicle_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "odometer_corrections_reading_id_fkey"
      columns: ["reading_id"]
isOneToOne: false
      referencedRelation: "odometer_readings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "odometer_corrections_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "odometer_corrections_vehicle_fk"
      columns: ["vehicle_id","user_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"odometer_readings": {
                  Row: {
                    "created_at": string,"id": string,"maintenance_id": string | null,"odometer_value": number,"reading_date": string,"source_type": string,"user_id": string,"vehicle_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"maintenance_id"?: string | null,"odometer_value": number,"reading_date": string,"source_type": string,"user_id": string,"vehicle_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"maintenance_id"?: string | null,"odometer_value"?: number,"reading_date"?: string,"source_type"?: string,"user_id"?: string,"vehicle_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "odometer_readings_maintenance_fk"
      columns: ["maintenance_id","user_id"]
isOneToOne: false
      referencedRelation: "maintenance_records"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "odometer_readings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "odometer_readings_vehicle_fk"
      columns: ["vehicle_id","user_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"email": string | null,"full_name": string | null,"id": string,"notifications_enabled": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id": string,"notifications_enabled"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id"?: string,"notifications_enabled"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_consents": {
                  Row: {
                    "accepted": boolean,"accepted_at": string | null,"consent_type": string,"created_at": string,"document_version": string,"id": string,"revoked_at": string | null,"seq": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted": boolean,"accepted_at"?: string | null,"consent_type": string,"created_at"?: string,"document_version": string,"id"?: string,"revoked_at"?: string | null,"seq"?: never,"user_id": string
                  }
                  Update: {
                    "accepted"?: boolean,"accepted_at"?: string | null,"consent_type"?: string,"created_at"?: string,"document_version"?: string,"id"?: string,"revoked_at"?: string | null,"seq"?: never,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_consents_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"vehicle_brands": {
                  Row: {
                    "catalog_version": string | null,"created_at": string,"id": string,"is_active": boolean,"is_system": boolean,"name": string,"updated_at": string,"user_id": string | null,"vehicle_type_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "catalog_version"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_system"?: boolean,"name": string,"updated_at"?: string,"user_id"?: string | null,"vehicle_type_id": string
                  }
                  Update: {
                    "catalog_version"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_system"?: boolean,"name"?: string,"updated_at"?: string,"user_id"?: string | null,"vehicle_type_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicle_brands_vehicle_type_id_fkey"
      columns: ["vehicle_type_id"]
isOneToOne: false
      referencedRelation: "vehicle_types"
      referencedColumns: ["id"]
    }
                  ]
                },"vehicle_models": {
                  Row: {
                    "brand_id": string,"catalog_version": string | null,"created_at": string,"id": string,"is_active": boolean,"is_system": boolean,"name": string,"updated_at": string,"user_id": string | null,"vehicle_type_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"catalog_version"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_system"?: boolean,"name": string,"updated_at"?: string,"user_id"?: string | null,"vehicle_type_id": string
                  }
                  Update: {
                    "brand_id"?: string,"catalog_version"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_system"?: boolean,"name"?: string,"updated_at"?: string,"user_id"?: string | null,"vehicle_type_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicle_models_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "vehicle_brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehicle_models_vehicle_type_id_fkey"
      columns: ["vehicle_type_id"]
isOneToOne: false
      referencedRelation: "vehicle_types"
      referencedColumns: ["id"]
    }
                  ]
                },"vehicle_types": {
                  Row: {
                    "catalog_version": string | null,"code": string,"created_at": string,"id": string,"is_active": boolean,"is_system": boolean,"name": string,"sort_order": number,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "catalog_version"?: string | null,"code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_system"?: boolean,"name": string,"sort_order"?: number,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "catalog_version"?: string | null,"code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_system"?: boolean,"name"?: string,"sort_order"?: number,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"vehicles": {
                  Row: {
                    "brand_id": string | null,"client_request_id": string | null,"created_at": string,"current_odometer": number,"custom_brand": string | null,"custom_model": string | null,"engine_description": string | null,"id": string,"is_active": boolean,"license_plate": string | null,"license_plate_normalized": string | null,"manufacture_year": number,"model_id": string | null,"model_year": number | null,"other_type_description": string | null,"photo_path": string | null,"updated_at": string,"usage_type": string | null,"user_id": string,"vehicle_type_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id"?: string | null,"client_request_id"?: string | null,"created_at"?: string,"current_odometer": number,"custom_brand"?: string | null,"custom_model"?: string | null,"engine_description"?: string | null,"id"?: string,"is_active"?: boolean,"license_plate"?: string | null,"license_plate_normalized"?: never,"manufacture_year": number,"model_id"?: string | null,"model_year"?: number | null,"other_type_description"?: string | null,"photo_path"?: string | null,"updated_at"?: string,"usage_type"?: string | null,"user_id": string,"vehicle_type_id": string
                  }
                  Update: {
                    "brand_id"?: string | null,"client_request_id"?: string | null,"created_at"?: string,"current_odometer"?: number,"custom_brand"?: string | null,"custom_model"?: string | null,"engine_description"?: string | null,"id"?: string,"is_active"?: boolean,"license_plate"?: string | null,"license_plate_normalized"?: never,"manufacture_year"?: number,"model_id"?: string | null,"model_year"?: number | null,"other_type_description"?: string | null,"photo_path"?: string | null,"updated_at"?: string,"usage_type"?: string | null,"user_id"?: string,"vehicle_type_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicles_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "vehicle_brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehicles_model_id_fkey"
      columns: ["model_id"]
isOneToOne: false
      referencedRelation: "vehicle_models"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehicles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehicles_vehicle_type_id_fkey"
      columns: ["vehicle_type_id"]
isOneToOne: false
      referencedRelation: "vehicle_types"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "current_user_consents": {
                  Row: {
                    "accepted": boolean,"accepted_at": string | null,"consent_type": string,"created_at": string,"document_version": string,"revoked_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "user_consents_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "admin_usage_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"app_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"assert_odometer_in_bounds":
{ Args: { "p_is_retroactive": boolean,"p_lower": number,"p_upper": number,"p_value": number }; Returns: undefined
                           },
"correct_odometer_reading":
{ Args: { "p_new_value": number,"p_reading_id": string,"p_reason": string }; Returns: Json
                           },
"create_maintenance":
{ Args: { "p_amount"?: number,"p_client_request_id": string,"p_custom_type"?: string,"p_item_brand"?: string,"p_item_model"?: string,"p_item_name": string,"p_items"?: Json,"p_maintenance_category_id": string,"p_maintenance_date": string,"p_notes"?: string,"p_ocr_processed"?: boolean,"p_ocr_reviewed"?: boolean,"p_odometer": number,"p_vehicle_id": string,"p_warranty_days"?: number,"p_warranty_expiration_date"?: string,"p_warranty_months"?: number,"p_warranty_odometer"?: number,"p_warranty_type"?: string,"p_workshop_name"?: string }; Returns: Json
                           },
"create_vehicle":
{ Args: { "p_brand_id"?: string,"p_client_request_id"?: string,"p_current_odometer": number,"p_custom_brand"?: string,"p_custom_model"?: string,"p_engine_description"?: string,"p_license_plate"?: string,"p_manufacture_year": number,"p_model_id"?: string,"p_model_year"?: number,"p_other_type_description"?: string,"p_usage_type"?: string,"p_vehicle_type_id": string }; Returns: string
                           },
"delete_maintenance":
{ Args: { "p_maintenance_id": string }; Returns: Json
                           },
"delete_vehicle":
{ Args: { "p_vehicle_id": string }; Returns: Json
                           },
"format_km":
{ Args: { "value": number }; Returns: string
                           },
"is_valid_plate":
{ Args: { "normalized": string }; Returns: boolean
                           },
"lock_user_vehicle":
{ Args: { "p_user_id": string,"p_vehicle_id": string }; Returns: {
              "brand_id": string | null,
"client_request_id": string | null,
"created_at": string,
"current_odometer": number,
"custom_brand": string | null,
"custom_model": string | null,
"engine_description": string | null,
"id": string,
"is_active": boolean,
"license_plate": string | null,
"license_plate_normalized": string | null,
"manufacture_year": number,
"model_id": string | null,
"model_year": number | null,
"other_type_description": string | null,
"photo_path": string | null,
"updated_at": string,
"usage_type": string | null,
"user_id": string,
"vehicle_type_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "vehicles"
        isOneToOne: true
        isSetofReturn: false
      } },
"normalize_plate":
{ Args: { "value": string }; Returns: string
                           },
"odometer_bounds":
{ Args: { "p_date": string,"p_exclude_reading_id"?: string,"p_vehicle_id": string }; Returns: Record<string, unknown>
                           },
"raise_business_error":
{ Args: { "p_code": string,"p_message": string }; Returns: undefined
                           },
"replace_maintenance_attachment":
{ Args: { "p_document_type": string,"p_file_name": string,"p_file_size": number,"p_maintenance_id": string }; Returns: Json
                           },
"require_user":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"update_maintenance":
{ Args: { "p_maintenance_date": string,"p_maintenance_id": string,"p_odometer": number }; Returns: Json
                           },
"update_odometer":
{ Args: { "p_odometer": number,"p_source_type"?: string,"p_vehicle_id": string }; Returns: number
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
